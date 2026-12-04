import { StatusBar } from "expo-status-bar";
import { StyleSheet, ScrollView } from "react-native";
import React, { useState, useEffect, useCallback } from "react";
import { useTranslation } from 'react-i18next';
import { useLocale } from '../../utils/LocaleContext';

import SpotSectors from "../../components/Routes_and_sectors/Sport_sector/spot_sectors";
import SpotRocksOverview from "../../components/Routes_and_sectors/SpotRocksOverview";
import ArticleBlock from "../../components/article/articl_block";
import ArticleImageGrid from "../../components/article/ArticleImageGrid";
import ImageViewerModal from "../../components/ImageViewerModal";
import Preloader from "../../components/Preloader";

import api, { corsUrl, imgUri, API_BASE_URL, IMG_BASES } from "../../utils/api";
import { loadArticleData, saveArticleData } from "../../utils/offlineStorage";
import { useRefetchOnReconnect } from "../../utils/useRefetchOnReconnect";
import OfflineError from "../../components/OfflineError";
import NotFoundMoved from "../../components/NotFoundMoved";
import { useRenamableSlug } from "../../utils/renamedSlug";
import PageFooter from "../../components/PageFooter";
import { useRememberViewed } from "../../utils/recentlyViewed";
import ArticleComments from "../../components/guide/ArticleComments";
import DirectionsButton from "../../components/guide/DirectionsButton";
import AreaConditions from "../../components/guide/AreaConditions";

const GALLERY_BASE = IMG_BASES.gallery;
const IMG_BASE = IMG_BASES.outdoor;

export default function App({ route }) {
  // Renamed slugs: a 404 is retried with the slug the website redirects to.
  const { slug, handle404, notFoundUrl } = useRenamableSlug('outdoor', route.params);
  const { t } = useTranslation();
  const { locale } = useLocale();
  const [globalOutdoorData, setGlobalOutdoorData] = useState({});
  const [localeOutdoorData, setLocaleOutdoorData] = useState({});
  const [globalOutdoorInfoData, setGlobalOutdoorInfoData] = useState({});
  const [isLoading, setLoading] = useState(true);
  const [noCache, setNoCache] = useState(false);
  const [viewer, setViewer] = useState(null);

  useRememberViewed('outdoor', globalOutdoorData.global_data, localeOutdoorData.title);

  const load = useCallback(() => {
    api.get(corsUrl(`${API_BASE_URL}/get_article/get_locale_article_on_page/outdoor/${locale}/` + slug))
      .then(({ data }) => {
        setGlobalOutdoorData(data);
        setLocaleOutdoorData(data.locale_data || {});
        setGlobalOutdoorInfoData(data.general_info || {});
        saveArticleData('outdoor', slug, data);
        setLoading(false);
      })
      .catch(async (err) => {
        if (await handle404(err)) { setLoading(false); return; }
        const cached = await loadArticleData('outdoor', slug);
        if (cached) {
          setGlobalOutdoorData(cached);
          setLocaleOutdoorData(cached.locale_data || {});
          setGlobalOutdoorInfoData(cached.general_info || {});
        } else {
          setNoCache(true);
        }
        setLoading(false);
      });
  }, [locale, slug]);

  useEffect(() => { setLoading(true); load(); }, [load]);
  useRefetchOnReconnect(load);

  if (isLoading) return <Preloader />;
  if (notFoundUrl) return <NotFoundMoved url={notFoundUrl} />;
  if (noCache) return <OfflineError />;

  const galleryUris = (globalOutdoorData.gallery_images || [])
    .map(img => imgUri(GALLERY_BASE, img.image, img.updated_at))
    .filter(Boolean);

  function openGallery(idx) {
    setViewer({ uris: galleryUris, idx });
  }

  function openSectorImage(uris, idx) {
    setViewer({ uris, idx });
  }

  return (
    <ScrollView style={styles.container}>
      <ArticleBlock
        local_data={localeOutdoorData}
        global_data={globalOutdoorData.global_data || {}}
        favoriteId={globalOutdoorData.global_data?.id}
        gearChecklist
        afterImageContent={
          <>
            <DirectionsButton parking={globalOutdoorData.global_data?.parking} />
            <AreaConditions articleId={globalOutdoorData.global_data?.id} category="outdoor" />
          </>
        }
        global_info_data={globalOutdoorInfoData}
        imgBase={IMG_BASE}
      />

      <SpotRocksOverview
        article_id={globalOutdoorData.global_data?.id}
        onImagePress={openSectorImage}
      />

      <SpotSectors
        article_id={globalOutdoorData.global_data?.id}
        onImagePress={openSectorImage}
      />

      <ArticleImageGrid title={t('article.gallery')} uris={galleryUris} onPress={openGallery} />

      <ImageViewerModal
        uris={viewer?.uris}
        initialIndex={viewer?.idx ?? 0}
        visible={viewer !== null}
        onClose={() => setViewer(null)}
      />

      <ArticleComments articleId={globalOutdoorData.global_data?.id} />

      <PageFooter />
      <StatusBar style="light" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
});
