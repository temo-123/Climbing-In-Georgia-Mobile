# Backend prompt — maps (Google Map + OpenStreetMap): API, admin, website

Paste everything below the line into a Claude Code session opened in the
backend repo (Laravel + Vue, github.com/temo-123/climbing.ge).

---

## 0. Summary

The Climbing In Georgia mobile app now shows every map in two forms:
**Google Map** (the pasted iframe, as on the website) and **OpenStreetMap**
(Leaflet). On the OpenStreetMap side it adds:
- **pin signs** by place category, plus a legend that filters them;
- **card popups**: photo + title, or a category banner when there's no photo;
- **"My location"**;
- **offline use**.

The API has no coordinates, so the app currently derives everything on the
phone from the Google links. That's fragile. Please:

1. **Store map geometry in our database** (main pin + features), filled
   automatically from the existing Google maps and editable in the admin
   (sections 1, 2, 4).
2. **Return it from the API**, including the data popups need (article card,
   pin photo, sign category), so clients don't have to guess (section 3).
3. **Add photos where pins have none:** summits, and pins themselves (sections 1b, 3d).
4. **Bring the same map experience to the website** (section 5).
5. *(Optional, phase 2)* **Offline map areas** via our own tiles (section 6).

The Google iframes stay exactly as they are; the Google tab keeps using them.

## Background: what the app does today (and why it's fragile)

Every map field is a pasted Google `<iframe>`:
- `articles.map`, `regions.map`, `mounts.map`, `events.map`;
- the site settings' `global_data.map`: the home page "Topo" map, one Google My
  Map of all of Georgia, `mid=1vp_Rgh8UmlN7nZGFGHChh_rRy1t5GdOv`.

Two kinds are in use:

| Kind | src | Coordinates |
|---|---|---|
| Google My Maps | `https://www.google.com/maps/d/(u/0/)embed?mid=<MID>` | none in the URL |
| Google Maps pin | `https://www.google.com/maps/embed?pb=…!2d<LNG>!3d<LAT>…` | the centre, inside `pb` |

The app derives OpenStreetMap data on the phone:

1. **`pb=` links:** reads `!2d<lng>!3d<lat>` from the URL. That gives one pin, only the
   map centre.
2. **My Maps:** downloads the public KML export
   `https://www.google.com/maps/d/kml?mid=<MID>&forcekml=1` and parses each
   `<Placemark>`:
   - `<name>`, `<description>`;
   - `<Point>` / `<LineString>` / `<Polygon>` (`lng,lat,alt`);
   - colour from the `styleUrl` id (`#icon-1771-FFEA00` → `#FFEA00`);
   - a photo attached to the pin (`ExtendedData` `gx_media_links`, or an `<img>`
     in the description). None of our maps has one yet.
3. **Article link:** a `climbing.ge/(outdoor|ice|indoor|mountaineering)/<url_title>`
   link in a description gives the pin an "Open" button and an **article card**
   (photo + title). To find the card, the app downloads the whole category list
   to look up one slug, and matches renamed slugs and unlinked pins itself
   (section 2, step "link_article_id").
4. **Sign category:** worked out from the link, then from words in the name, then
   from the few My Maps colours that are consistent. Our My Maps colours are not:
   blue is ice on one map and parking or a camp on another.
5. **Summits:** come from `summit/list_filtered/{mount_id}` and
   `summit/list_by_mount/{lang}`. They have `latitude/longitude`, but every
   summit's `image` is `null`.
6. **Offline:** the parsed pins are cached on the phone.

Why this is fragile:
- It depends on every My Map staying **public**, and on an undocumented Google
  export URL.
- `pb=` links give only a centre point.
- Pins have no type, no Georgian title, and no photo.
- Links to articles exist only as free text, and many are old, renamed slugs.
- There are no coordinates at all for "all spots on one map" or for distance /
  "near me" features.

## 1. Database

### 1a. Main pin on each mappable record

Add to `articles`, `events`, `mounts`, `regions` and the site-settings record
(the model behind `get_site_data`):

```php
$table->decimal('latitude', 10, 7)->nullable()->after('map');
$table->decimal('longitude', 10, 7)->nullable()->after('latitude');
```

Meaning: the record's main location.
- For an article: the crag, gym or route start.
- For a region, massif or the site map: the centre. It's optional and can be
  computed from the features.

Keep `articles.parking` unchanged; the app's Directions button reads it.

### 1b. Map features (polymorphic)

New table `map_features`:

| column | type | notes |
|---|---|---|
| id | bigIncrements | |
| mappable_type | string | morph: the real model classes of Article, Region, Mount, Event and the site-settings model |
| mappable_id | unsignedBigInteger | index together with type |
| kind | enum `point`, `line`, `area` | |
| type | string(30) nullable | see **Pin signs** below |
| title | string(255) nullable | English |
| ka_title | string(255) nullable | Georgian (same pattern as summits' `title` / `ka_title`) |
| note | text nullable | English (short; clients show 4 lines) |
| ka_note | text nullable | Georgian |
| photo | string(255) nullable | the pin's own photo: an uploaded filename (new base `public/images/map_feature_img/`), or an external URL imported from My Maps |
| coords | json | `[[lat, lng], …]`: 1 pair for a point, ≥ 2 for a line, ≥ 3 for an area (ring, not closed) |
| color | string(7) nullable | `#RRGGBB`: for lines / areas; pins are coloured by sign |
| link_article_id | unsignedBigInteger nullable | FK → `articles.id`, `nullOnDelete()` |
| sort | unsignedInteger default 0 | |
| source | string(20) default `manual` | `manual` / `google_kml` / `google_pb` |
| timestamps | | |

Models: `MapFeature` (`morphTo mappable`, `belongsTo linkArticle`, cast
`coords` → array). Add `morphMany(MapFeature::class, 'mappable')->orderBy('sort')`
as `map_features()` on every mappable model.

**Coordinate order is `[lat, lng]` everywhere in our DB/API** (Leaflet
order). KML and GeoJSON use `lng,lat`, so swap when importing.

Validation (admin + import):
- lat −90…90, lng −180…180;
- **warn (don't reject)** when a point falls outside Georgia's rough bbox, lat 41.0–43.7 /
  lng 39.9–46.8. That usually means swapped lat/lng.

### 1c. Pin signs (one list shared by app, website and API)

Each point is drawn as a coloured round pin with a white Font Awesome glyph.
The app's legend lists the signs on the current map and can hide / show each.
Please use exactly these keys, colours and glyphs. App source:
`utils/mapCategories.js`, colours `MAP_PIN_COLORS` in `assets/styles/styles.js`.

| sign key | legend (en / ka) | colour | FA glyph | `type` values | auto rule when `type` is empty (first match wins) |
|---|---|---|---|---|---|
| `crag` | Crags / საცოცი ადგილები | `#e8590c` | `hill-rockslide` | `crag`, `sector` | linked **outdoor** article; name starts "Sector …"; name has "climbing", "boulder", "via ferrata", "ცოცვ", "სექტორ", "скал" |
| `ice` | Ice climbing / ყინულზე ცოცვა | `#1c7ed6` | `icicles` | `ice` | linked **ice** article; "ice", "icefall", "dry tool", "ყინულ" |
| `gym` | Climbing gyms / საცოცი დარბაზები | `#d6336c` | `dumbbell` | `gym` | linked **indoor** article; "gym", "bouldering club", "დარბაზ" |
| `mountain` | Mountain routes / სამთო მარშრუტები | `#4f6276` | `mountain-sun` | (none) | linked **mountaineering** article |
| `summit` | Summits / მწვერვალები | `#6c45c4` | `flag` | `summit` | a summit record; name "Mount …", "Mt …", "massif", "peak", "მწვერვ" |
| `event` | Events / ღონისძიებები | `#b07a17` | `trophy` | (none) | an event's own pin |
| `parking` | Parking / პარკინგი | `#364fc7` | `square-parking` | `parking` | "parking", "პარკ", "парк" |
| `transport` | Bus & transport / ავტობუსი და ტრანსპორტი | `#0b7285` | `bus` | `bus_stop` | "bus", "cable car", "station", "ავტობ", "გაჩერ" |
| `stay` | Camps & huts / ბანაკები და ქოხები | `#2f9e44` | `campground` | `camp`, `hut` | "camp", "hut", "guesthouse", "hotel", "ბანაკ", "ქოხ", "სასტუმრ" |
| `food` | Food & drinks / კვება | `#c2255c` | `utensils` | `food` | "bar", "cafe", "restaurant", "კაფე" |
| `shop` | Shops / მაღაზიები | `#7a5a3c` | `store` | `shop` | "shop", "store", "market", "მაღაზ" |
| `water` | Water / წყალი | `#15aabf` | `droplet` | `water` | "water", "source", "spring", "წყარო", "ჩანჩქერ" |
| `place` | Other places / სხვა ადგილები | `#56646e` | `location-dot` | `viewpoint`, `danger`, `other` | anything else |

The full order of the name rules is in `utils/mapCategories.js`. A few details:
- "Sector …" first, so `Sector "Parking"` is a crag.
- `parking` and `transport` before `gym` and `ice`.
- `summit` before `crag`.
- `crag` before `stay`: "Rock climbing at Caukhi camp" is a crag, but
  "Climber's Hut" is a place to stay.

Only after the name rules come the My Maps colours that are consistent:
`#FFEA00` crag, `#FF5252` gym, `#4E342E` shop, `#0F9D58` stay.

**The API returns the resolved `sign` on every feature** (section 3a), so clients
stop guessing. Once `type` is set, `sign` comes from `type`; only empty types use
the rules above.

## 2. Import from the existing Google maps

Artisan command `php artisan maps:import-google {--model=} {--id=} {--force} {--dry-run}`,
also callable for one record from the admin (section 4):

1. **Find the src:** take the `src` of the first `<iframe>` in `map`. Decode `&amp;`,
   and turn a protocol-relative `//…` into `https://…`.
2. **My Maps** (`/maps/d/…embed?mid=`): GET
   `https://www.google.com/maps/d/kml?mid=<MID>&forcekml=1` (follow redirects,
   15 s timeout). Parse it with DOM / `SimpleXMLElement`, register the
   `http://www.opengis.net/kml/2.2` namespace, and walk every `Placemark`,
   including nested `Folder`s and `MultiGeometry`.
   - **Geometry:** `Point` → `kind=point`, `LineString` → `line`, `Polygon`
     (outer ring) → `area`. Coordinates are `lng,lat[,alt]` separated by
     whitespace → `[[lat,lng]…]`.
   - **`title`:** `<name>`. **Unwrap `<![CDATA[…]]>` before stripping tags.**
     Several of our pin names are wrapped in CDATA (`Climbing in "S.K.Lucky"`),
     and stripping tags first empties them.
   - **`note`:** `<description>`, with tags stripped and the climbing.ge URL removed.
   - **`color`:** from `styleUrl`, the first 6-hex group in the style id
     (`#icon-1771-FFEA00` → `#FFEA00`, `#line-000000-1200` → `#000000`).
   - **`photo`:** the first http(s) URL in `ExtendedData/Data[@name="gx_media_links"]/value`
     (space-separated), else the first `<img src>` in the description.
   - **`link_article_id`:** if the description has
     `climbing.ge/(outdoor|ice|indoor|mountaineering)/<url_title>`, URL-decode the
     slug; slugs may contain `(`, `)`, `"`. **Many pins link old, renamed slugs**,
     e.g. the home map's `climbing_in_katskhi_chiatura`, which is now
     `Climbing_In_Katskhi_(Chiatura)`. Resolve in this order, as the app does
     (`utils/articleCards.js`):
     1. exact `url_title`, case-insensitive;
     2. the slug-rename / redirect history, if the backend keeps one;
     3. the same slug with punctuation removed (letters and digits only, Latin + Georgian);
     4. one slug containing the other, when exactly one article of that category
        fits (`climbing_in_s.k.lucky` ↔ `S.K.Lucky`);
     5. for pins **without** a link: the pin name against article titles / slugs,
        exact, or the only one starting with it ("Climbing in Kutaisi" →
        "Climbing In Kutaisi(Choma)").

     Today this resolves 17 of the home map's 41 pins. The rest are camps, huts,
     summits and shops, which correctly have no article. **Print unresolved links**,
     e.g. "Ananuri Climbing" → `Climbing_near_Ananuri` and "Gveleti Big Icefall"
     → `icw_climbing_in_gvelet`, so they can be fixed in My Maps.
   - **`type`:** from the section 1c rules, stored as the matching `type` value.
     Use `other` when only `place` fits.
   - **`source`:** `google_kml`.
3. **Pin link** (`/maps/embed?pb=`): read `!2d<lng>!3d<lat>`.
   - If the record has no `latitude/longitude` yet, set them there.
   - Otherwise create one `point` feature (`source = google_pb`).
   - A `!2s<name>` part, if present, becomes its title.
4. **Main pin:** when the record's `latitude/longitude` is empty, set it from the first
   point feature (articles), or from the bbox centre of all features (regions,
   mounts, site map).
5. **Idempotent:** re-running replaces only that record's features where
   `source != 'manual'`, never manual edits. `--force` also overwrites
   `latitude/longitude`. `--dry-run` prints what it would do.
6. **Errors:** log what failed. A KML that's not public answers HTTP 4xx or an HTML
   page instead of XML. Never throw for the whole batch.

Run it once for everything after deploying. After that, run it whenever a map field
is saved in the admin: queue a job from the model's `saved` event when `map` changed.

## 3. API

General rules:
- Real API routes returning JSON. This backend's SPA catch-all answers unmatched
  paths with the HTML shell and status 200, so verify with `curl`: check the body /
  `Content-Type`, not just the status.
- Numbers must be JSON numbers, not strings. Today ids come back as strings
  (`"id": "1"`); please keep the new fields numeric.
- Image URL rules, used for every `*_url` below:
  - base `https://climbing.ge/public/images/<dir>/`;
  - encode `{` → `%7B` and `}` → `%7D`: filenames contain `{123456}`, and paths
    without `public/` return the SPA HTML for those;
  - append `?v=<urlencoded updated_at>` of the record that owns the image.

  This must equal exactly what the app builds with `imgUri(base, file, updated_at)`,
  so the offline image cache keys match.

### 3a. Add to the existing responses (no breaking changes)

Wherever these objects are serialized today, add `latitude`, `longitude` and
`map_features` (eager-load to avoid N+1):

- **Articles:** `global_data` in `get_article/get_locale_articles/{type}/{lang}`,
  `get_article/get_locale_article_on_page/{type}/{lang}/{url_title}`,
  `get_outdoor/get_spots_by_regions/{lang}` (`spot.area.global_data`), and
  `get_mount_route/get_mount_routes_by_maunt/{lang}`.
- **Regions:** `region` objects in `get_outdoor/get_spots_by_regions/{lang}` and
  `get_region/get_local_regions/{lang}`.
- **Massifs:**
  - `mount.global_data` in `get_mount_route/get_mount_routes_by_maunt/{lang}` and
    `get_mount/on_page/{lang}/{id}`;
  - `mount` in `summit/list_by_mount/{lang}`, the app's summit list, which groups by
    massif with a Show Map button per massif.
- **Events:** `global_event` in `get_event/get_event_on_site_page/{lang}/{url_title}`.
- **Site map:** `global_data` in `get_site_data/get_site_locale_data_for_site/{lang}`
  (section 3c).

List endpoints may omit `map_features` if payload size matters. Keep
`latitude/longitude` on lists, because a category map needs them.

Feature JSON (`title` / `note` localized by `{lang}`, falling back to English):

```json
{
  "id": 12,
  "kind": "point",
  "type": "parking",
  "sign": "parking",
  "title": "Parking 1",
  "note": "",
  "coords": [[42.0912, 44.7523]],
  "color": "#0288D1",
  "photo_url": null,
  "link": {
    "category": "outdoor",
    "url_title": "Climbing_In_Sveri(Chiatura)",
    "title": "Climbing In Sveri (Chiatura)",
    "image": "2026-10-19-16-10-24-1792414764{665354}.webp",
    "image_url": "https://climbing.ge/public/images/outdoor_img/2026-10-19-16-10-24-1792414764%7B665354%7D.webp?v=2026-10-19T12%3A59%3A24.000000Z",
    "updated_at": "2026-10-19T12:59:24.000000Z"
  }
}
```

- **`sign`:** the section 1c key, always set for points (`null` for lines / areas).
  It comes from `type`, the link, or the auto rules.
- **`photo_url`:** the pin's own photo. An uploaded file goes under
  `map_feature_img/` with the image rules; an imported external URL is passed as is.
  `null` when there's none.
- **`link`:** `null` without `link_article_id`. Otherwise the linked article's **card**:
  - `title`: in `{lang}`;
  - `image` and `updated_at`: the article's;
  - `image_url`: base per category, `outdoor_img/`, `ice_img/`, `indoor_img/`,
    `mount_route_img/`, `other_img/`;
  - `category`: the article's `category` column.

**Popup photo order on clients:** `link.image_url` → `photo_url` → no photo. With
no photo, show the sign banner (section 5).

### 3b. New endpoint: one map for a whole category

`GET /api/map/category/{category}/{lang}`, with `category` one of `outdoor`, `ice`,
`indoor`, `mount_route`, `events`. Public and cacheable
(`Cache-Control: max-age=3600`). Returns every **published** record of that category
that has coordinates:

```json
[
  {
    "id": 14,
    "category": "outdoor",
    "sign": "crag",
    "url_title": "Climbing_In_Birtvisi",
    "title": "Climbing In Birtvisi",
    "image": "2025-…{123456}.webp",
    "image_url": "https://climbing.ge/public/images/outdoor_img/2025-…%7B123456%7D.webp?v=2026-10-19T12%3A59%3A24.000000Z",
    "updated_at": "2026-10-19T12:59:24.000000Z",
    "latitude": 41.6372,
    "longitude": 44.5411,
    "region_id": 3
  }
]
```

- `mount_route`: use the route's `latitude/longitude`, falling back to its massif's.
- `events`: only upcoming events, `sign: "event"`.

### 3c. The home page map (site settings)

The home page map is **not** the region maps. It's the site settings'
`global_data.map`, returned by `GET /api/get_site_data/get_site_locale_data_for_site/{lang}`.
It's one Google My Map of all of Georgia: today 41 pins, which the app sorts into
19 crags, 4 ice, 3 gyms, 7 summits, 5 camps and huts, and 3 shops. Its caption is
`locale_data.topo_description` ("Interactive map and climbing topos of Georgia").

- **Same treatment as the other map fields:** `latitude` / `longitude` (centre) plus
  `map_features`, filled by the section 2 import and editable in the site-settings
  admin with the section 4 editor.
- **Return them in the same response:** `global_data.latitude`, `global_data.longitude`,
  `global_data.map_features` (features as in 3a).
- **Pin types matter most on this map.** Please type the camps, huts, summits and
  shops (`camp`, `hut`, `summit`, `shop`).

### 3d. Summit photos

Every summit's `image` is `null` today, so summit pins only get the violet "Summits"
banner. Please:
- Add photo upload to the summit admin form. New base
  `public/images/summit_img/`, same `{…}` filename scheme as other images.
- Return `image`, `updated_at` and a ready `image_url` (image rules above) in
  `summit/list`, `summit/list_by_mount/{lang}`, `summit/list_filtered/{mount_id}`
  and `summit/show/{url_title}`.
- Also return `ka_title` in the list endpoints. Today only `show` has it, and the
  app's summit cards want both names.

## 4. Admin (user.climbing.ge editor)

In the article, region, mount, event **and site-settings** forms, next to the
existing "map" textarea:

- **Map:** a Leaflet map (the project already uses `@vue-leaflet/vue-leaflet`, see
  `MountMassifOsmMapComponent.vue`) with OSM / Topo / Satellite layers. Draw
  features with the section 1c signs.
- **Main pin:** click or drag to set `latitude/longitude`. Also show two numeric
  inputs, and a "paste lat, lng" field that accepts Google's `42.2379, 43.3009`
  format.
- **Features list:** add a point, line or area by clicking on the map. Each row has:
  - **type select**, showing each sign with its colour and glyph, plus a preview of
    the sign the auto rules would pick when type is empty;
  - title (en + ka) and note (en + ka);
  - **photo upload**;
  - colour (lines / areas);
  - "links to article" select;
  - sort and delete.

  Rows are saved with `source = manual`.
- **"Import from Google map" button:** runs section 2 for this record and shows the
  result: features found, unresolved links, errors such as "My Map is not public".

## 5. Website

Use the new data wherever the Google iframe is shown today, with the same
**Google Map / OpenStreetMap** switch the massif card already has
(`MountMassifCardComponent.vue`).

**Which tab opens first (same rule as the app):**

| Where | First tab | Why |
|---|---|---|
| Region / massif "Show Map" modals on list pages (incl. the summit list) | **OpenStreetMap** | an overview of several places with cards |
| Home page "Climbing map of Georgia" (site settings map) | **OpenStreetMap** | same, for the whole country |
| Article and event pages | **Google Map** | the single place, plus Google's directions and Street View |

When a record has only one of the two, show that one with no switch.

**OpenStreetMap view, the same as the app's `components/map/OsmMap.jsx`:**
- **Layers:** Map (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`), Topo
  (OpenTopoMap, `maxNativeZoom: 17`) and Satellite (Esri World Imagery,
  `maxNativeZoom: 18`). Map `maxZoom: 19`, so zooming past a layer's last level
  enlarges it instead of going blank.
- **Pins:** section 1c signs (`sign` from the API): a 30 px round pin in the sign
  colour, white glyph, white border. Pins with a photo are 36 px with a yellow
  (`#ffc233`) border.
- **Lines / areas:** the feature `color`, 4 px lines, 18 % area fill.
- **Legend** (bottom left, collapsed by default): coloured dots + "Legend". Open, it
  lists only the signs on this map with counts; tap a row to hide / show those pins.
- **"Show all"** (fit all features), a **metric scale bar**, and large touch-friendly
  zoom buttons.
- **"My location":** `navigator.geolocation`, a blue dot with an accuracy circle. It
  stays in the browser and is never sent to the server.
- **Pin popup = card, 210–240 px wide:**
  1. **Header:** the photo (`link.image_url`, else `photo_url`, 118 px tall, cover).
     Without a photo, or if the photo fails to load, show a 64 px **banner in the
     sign colour** with the glyph and the uppercase legend label.
  2. Title (bold), then the pin's own name under it when it differs from the
     article title.
  3. Note, **clamped to 4 lines**.
  4. Buttons: **Open ›** (linked article or summit) and **Directions**
     (`https://www.google.com/maps/dir/?api=1&destination=lat,lng`).

**Places:**
- **`RegionMapModalComponent.vue`:** region features + the region's articles' pins.
- **`MountSummitsMapModalComponent.vue`:** summits (with photos once 3d exists) +
  massif features. The summit list page's per-massif Show Map uses it too.
- **Article and event pages:** article features. The page's own pin shows the page's
  photo and has no "Open".
- **Home page** (`IndexPageComponent.vue`): a "Climbing map of Georgia" card (accent
  background, the `map` sketch, yellow "Open map" button, "OpenStreetMap · Google"
  badges) that opens a large modal (StackModal `xxxl`):
  - OpenStreetMap tab (default): the site map's features;
  - Google tab: the same site map's embed.

  Card text: `topo_description`. App version: `components/map/HomeMapCard.jsx`.
- *Optional:* "All on map" on list pages via `/api/map/category/…`.

## 6. Optional, phase 2: offline map areas (own tiles)

The app's OpenStreetMap view already works offline for pins and popups. But map
**tiles** can't be pre-downloaded from `tile.openstreetmap.org`, OpenTopoMap or Esri:
their usage policies forbid bulk prefetching for offline use. The app only reuses
tiles already viewed. Real offline areas need tiles we're allowed to store:

- Generate a **Georgia extract** of OpenStreetMap data, e.g. a Protomaps `.pmtiles`
  file, or OpenMapTiles / Planetiler → MBTiles. Serve it from our own server or
  storage. The data is ODbL: keep the "© OpenStreetMap contributors" attribution.
- `GET /api/map/offline_packages` → per region / massif:
  `{ id, name, bbox: [s, w, n, e], min_zoom, max_zoom, size_bytes, url, updated_at }`.
  The app would offer "Download map area" next to the existing offline download.
- Optional hillshade / contours for a Topo-like style.

Only start this after sections 1–5. It needs a decision on hosting and storage size,
so please estimate size per zoom level for Georgia (z ≤ 14 vs z ≤ 16) first.

## 7. Mobile app compatibility (for information)

Already shipped in the app, without these backend changes:
- the Google / OSM switch and first-tab rules;
- signs and legend;
- card popups and sign banners;
- the matching rules in section 2;
- the summit list grouped by massif;
- offline pins (`@kml_<mid>` cache, prefetched by the offline download).

Once the API sends `latitude/longitude`, `map_features` (with `sign`, `photo_url`,
`link.image_url`) and summit `image_url`, the app will switch to those and keep its
current derivation as the fallback for records without them. **Don't rename or remove
the `map` or `parking` fields.**

## 8. Done when

- **Database:** migrations, models and relations exist, and `php artisan migrate` runs
  cleanly on a copy of production.
- **Import:**
  - `php artisan maps:import-google --dry-run` lists features for:
    - region 1 (Chiatura: 4 pins linked to Sveri, Chiatura, Navardzeti…);
    - article `climbing_in_jinvali_ananuri` (crag + 2 parking points);
    - the site map (41 pins, ≥ 17 linked, unresolved links printed).
  - CDATA pin names come through non-empty.
- **API:**
  - `curl …/api/get_region/get_local_regions/en`: `latitude`, `longitude`,
    `map_features` on each region, as JSON numbers, and every point has `sign`.
  - `curl …/api/get_site_data/get_site_locale_data_for_site/en`:
    `global_data.map_features`, about 41 pins with signs matching the app (19 crag,
    4 ice, 3 gym, 7 summit, 5 stay, 3 shop).
  - `curl …/api/map/category/outdoor/en` returns JSON (not the SPA HTML).
  - Every `image_url` / `photo_url` returns an actual image (`Content-Type: image/…`)
    with `curl`.
  - Summits: after uploading one summit photo in the admin, `summit/list_by_mount/en`
    returns its `image_url`.
- **Website:**
  - Region modals, massif modals and the home map open on OpenStreetMap; article and
    event maps open on Google.
  - Pins show signs, the legend filters them, and popups are cards (photo or sign
    banner, 4-line note).
  - "My location" works.
- **Admin:** the map editor saves manual features with type, photo and Georgian texts,
  and re-running the import doesn't touch them.
