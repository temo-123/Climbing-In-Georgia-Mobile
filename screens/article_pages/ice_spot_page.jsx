import React, { useState, useEffect, useCallback } from "react";
import { StatusBar } from "expo-status-bar";
import { StyleSheet, ScrollView } from "react-native";
import { useTranslation } from 'react-i18next';
import { useLocale } from '../../utils/LocaleContext';

import IceSectors from "../../components/Routes_and_sectors/Ice_sectors/ice_sectors";
import SpotRocksOverview from "../../components/Routes_and_sectors/SpotRocksOverview";
import ArticleBlock from "../../components/article/articl_block";
import ArticleImageGrid from "../../components/article/ArticleImageGrid";
import ImageViewerModal from "../../components/ImageViewerModal";
import Preloader from "../../components/Preloader";
import OfflineError from "../../components/OfflineError";
import NotFoundMoved from "../../components/NotFoundMoved";
import { useRenamableSlug } from "../../utils/renamedSlug";
import PageFooter from "../../components/PageFooter";
import { useRememberViewed } from "../../utils/recentlyViewed";
import ArticleComments from "../../components/guide/ArticleComments";
import DirectionsButton from "../../components/guide/DirectionsButton";
import AreaConditions from "../../components/guide/AreaConditions";

import api, { corsUrl, imgUri, API_BASE_URL, IMG_BASES } from "../../utils/api";
import { loadArticleData, saveArticleData } from "../../utils/offlineStorage";
import { useRefetchOnReconnect } from "../../utils/useRefetchOnReconnect";

const GALLERY_BASE = IMG_BASES.gallery;
const IMG_BASE = IMG_BASES.ice;

export default function App({ route }) {
  // Renamed slugs: a 404 is retried with the slug the website redirects to.
  const { slug, handle404, notFoundUrl } = useRenamableSlug('ice', route.params);
  const { t } = useTranslation();
  const { locale } = useLocale();
  const [globalIceData, setGlobalIceData] = useState({});
  const [localeIceData, setLocaleIceData] = useState({});
  const [globalIceInfoData, setGlobalIceInfoData] = useState({});
  const [isLoading, setLoading] = useState(true);
  const [noCache, setNoCache] = useState(false);
  const [viewer, setViewer] = useState(null);

  useRememberViewed('ice', globalIceData.global_data, localeIceData.title);

  const load = useCallback(() => {
    api.get(corsUrl(`${API_BASE_URL}/get_article/get_locale_article_on_page/ice/${locale}/` + slug))
      .then(({ data }) => {
        setGlobalIceData(data);
        setLocaleIceData(data.locale_data || {});
        setGlobalIceInfoData(data.general_info || {});
        saveArticleData('ice', slug, data);
        setLoading(false);
      })
      .catch(async (err) => {
        if (await handle404(err)) { setLoading(false); return; }
        const cached = await loadArticleData('ice', slug);
        if (cached) {
          setGlobalIceData(cached);
          setLocaleIceData(cached.locale_data || {});
          setGlobalIceInfoData(cached.general_info || {});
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

  const galleryUris = (globalIceData.gallery_images || [])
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
        local_data={localeIceData}
        global_data={globalIceData.global_data || {}}
        favoriteId={globalIceData.global_data?.id}
        gearChecklist
        afterImageContent={
          <>
            <DirectionsButton parking={globalIceData.global_data?.parking} />
            <AreaConditions articleId={globalIceData.global_data?.id} category="ice" />
          </>
        }
        global_info_data={globalIceInfoData}
        imgBase={IMG_BASE}
      />

      <SpotRocksOverview
        article_id={globalIceData.global_data?.id}
        onImagePress={openSectorImage}
      />

      <IceSectors
        article_id={globalIceData.global_data?.id}
        onImagePress={openSectorImage}
      />

      <ArticleImageGrid title={t('article.gallery')} uris={galleryUris} onPress={openGallery} />

      <ImageViewerModal
        uris={viewer?.uris}
        initialIndex={viewer?.idx ?? 0}
        visible={viewer !== null}
        onClose={() => setViewer(null)}
      />

      <ArticleComments articleId={globalIceData.global_data?.id} />

      <PageFooter />
      <StatusBar style="light" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
});
