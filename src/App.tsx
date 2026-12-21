import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Plus } from 'lucide-react';
import { api, setAuthToken } from './api';
import { clearTabCache, setCachedConfig, setCachedConversations, setCachedKnowledge } from './lib/tabCache';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { AiBurstTransition } from './components/AiBurstTransition';
import { AuthScreen } from './components/AuthScreen';
import { LandingShowcase, type FeatureScreenAnchor } from './components/LandingShowcase';
import { RibbonWaveCanvas } from './components/RibbonWaveCanvas';
import { TabStageHeader } from './components/TabStageHeader';
import { TopNav } from './components/TopNav';

const loadAdminOverviewTab = () =>
  import('./components/AdminOverviewTab').then((m) => ({ default: m.AdminOverviewTab }));
const loadAdminWidgetTab = () =>
  import('./components/AdminWidgetTab').then((m) => ({ default: m.AdminWidgetTab }));
const loadConfigTab = () =>
  import('./components/ConfigTab').then((m) => ({ default: m.ConfigTab }));
const loadConversationsTab = () =>
  import('./components/ConversationsTab').then((m) => ({ default: m.ConversationsTab }));
const loadKnowledgeTab = () =>
  import('./components/KnowledgeTab').then((m) => ({ default: m.KnowledgeTab }));
const loadOverviewTab = () =>
  import('./components/OverviewTab').then((m) => ({ default: m.OverviewTab }));
const loadWebsitesTab = () =>
  import('./components/WebsitesTab').then((m) => ({ default: m.WebsitesTab }));

const loadEmbedFlow3DScene = () =>
  import('./components/EmbedFlow3DScene').then((m) => ({ default: m.EmbedFlow3DScene }));
const EmbedFlow3DScene = lazy(loadEmbedFlow3DScene);
const AdminOverviewTab = lazy(loadAdminOverviewTab);
const AdminWidgetTab = lazy(loadAdminWidgetTab);
const ConfigTab = lazy(loadConfigTab);
const ConversationsTab = lazy(loadConversationsTab);
const KnowledgeTab = lazy(loadKnowledgeTab);
const OverviewTab = lazy(loadOverviewTab);
const WebsitesTab = lazy(loadWebsitesTab);
import type {
  AdminOverviewResponse,
  AdminProfile,
  AdminTab,
  DashboardTab,
  OverviewResponse,
  OwnerProfile,
  PortalMode,
  WebsiteItem,
} from './types';

export default function App() {
  const [portalMode, setPortalMode] = useState<PortalMode>('client');
  const [owner, setOwner] = useState<OwnerProfile | null>(null);
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [adminTab, setAdminTab] = useState<AdminTab>('overview');
  const [adminOverview, setAdminOverview] = useState<AdminOverviewResponse | null>(null);
  const [loadingAdminOverview, setLoadingAdminOverview] = useState(false);
  const [adminOverviewError, setAdminOverviewError] = useState<string | null>(null);
  const [adminSelectedWebsiteId, setAdminSelectedWebsiteId] = useState<string | null>(null);

  const [websites, setWebsites] = useState<WebsiteItem[]>([]);
  const [websitesLoaded, setWebsitesLoaded] = useState(false);
  const [activeWebsiteId, setActiveWebsiteId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [bootingDemo, setBootingDemo] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [landingProgress, setLandingProgress] = useState(0);
  const [burstActive, setBurstActive] = useState(false);
  const [burstLabel, setBurstLabel] = useState('Initializing AI Workspace');
  const featureAnchorsRef = useRef<FeatureScreenAnchor[]>([
    { x: 0, y: 0, radius: 200, visible: false },
    { x: 0, y: 0, radius: 200, visible: false },
    { x: 0, y: 0, radius: 200, visible: false },
    { x: 0, y: 0, radius: 200, visible: false },
  ]);

  const handleBurstComplete = useCallback(() => {
    setBurstActive(false);
  }, []);

  const handleEnterAuth = useCallback((mode?: PortalMode) => {
    if (mode) setPortalMode(mode);
    window.scrollTo({ top: 0 });
    setShowAuth(true);
  }, []);

  const loadWebsites = useCallback(async (selectId?: string) => {
    const res = await api.listWebsites();
    setWebsites(res.websites);
    setWebsitesLoaded(true);
    setActiveWebsiteId((prev) => {
      if (selectId && res.websites.some((w) => w.id === selectId)) return selectId;
      if (prev && res.websites.some((w) => w.id === prev)) return prev;
      return res.websites[0]?.id ?? null;
    });
    if (res.websites.length === 0) {
      setActiveTab('websites');
    }
  }, []);

  const loadOverview = useCallback(async (websiteId: string) => {
    setLoadingOverview(true);
    try {
      const res = await api.getOverview(websiteId);
      setOverview(res);
    } catch {
      setOverview(null);
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    // Eagerly warm all UI chunks + hero backdrop/model after first paint so every transition & tab switch is instant
    const timer = window.setTimeout(() => {
      void Promise.all([
        loadEmbedFlow3DScene(),
        loadOverviewTab(),
        loadWebsitesTab(),
        loadKnowledgeTab(),
        loadConfigTab(),
        loadConversationsTab(),
        loadAdminOverviewTab(),
        loadAdminWidgetTab(),
      ]).catch(() => {});
    }, 120);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1' && !owner) {
      setBootingDemo(true);
      api
        .loginDemo()
        .then((res) => {
          setAuthToken(res.token);
          setOwner(res.owner);
        })
        .catch(() => {})
        .finally(() => setBootingDemo(false));
    }
  }, [owner]);

  useEffect(() => {
    if (!owner) return;
    // Warm all Client tab JS chunks immediately so every tab opens instantaneously
    void Promise.all([
      loadOverviewTab(),
      loadWebsitesTab(),
      loadKnowledgeTab(),
      loadConfigTab(),
      loadConversationsTab(),
    ]).catch(() => {});
    void loadWebsites();
  }, [owner, loadWebsites]);

  useEffect(() => {
    if (!owner || !activeWebsiteId) {
      setOverview(null);
      return;
    }
    void loadOverview(activeWebsiteId);
    // Background prefetch Knowledge, Config, and Conversations so tab switches render instantly
    void api
      .listKnowledge(activeWebsiteId)
      .then((res) => setCachedKnowledge(activeWebsiteId, res.documents))
      .catch(() => {});
    void api
      .getConfig(activeWebsiteId)
      .then((res) => setCachedConfig(activeWebsiteId, res.config))
      .catch(() => {});
    void api
      .listConversations(activeWebsiteId)
      .then((res) => setCachedConversations(activeWebsiteId, res.conversations))
      .catch(() => {});
  }, [owner, activeWebsiteId, loadOverview]);

  const loadAdminOverview = useCallback(async () => {
    setLoadingAdminOverview(true);
    setAdminOverviewError(null);
    try {
      const res = await api.getAdminOverview();
      setAdminOverview(res);
      setAdminSelectedWebsiteId((prev) => {
        if (prev && res.clients.some((c) => c.website.id === prev)) return prev;
        return res.clients[0]?.website.id ?? null;
      });
    } catch (err) {
      setAdminOverviewError(err instanceof Error ? err.message : 'Failed to load registered clients from server.');
    } finally {
      setLoadingAdminOverview(false);
    }
  }, []);

  useEffect(() => {
    if (!admin) return;
    // Warm both Admin tab JS chunks immediately on sign-in
    void Promise.all([loadAdminOverviewTab(), loadAdminWidgetTab()]).catch(() => {});
    void loadAdminOverview();
  }, [admin, loadAdminOverview]);

  // Restore Supabase session on mount & listen for auth state / password recovery events
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    let active = true;

    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!active) return;
        const session = data.session;
        if (session?.access_token && session.user?.email_confirmed_at && !owner && !admin) {
          try {
            const exchanged = await api.exchangeSupabaseSession({ accessToken: session.access_token });
            if (active) {
              setAuthToken(exchanged.token);
              setOwner(exchanged.owner);
            }
          } catch {
            // session invalid or unverified
          }
        }
      })
      .catch(() => {});

    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setOwner(null);
        setAdmin(null);
        setRecoveryMode(true);
      } else if (event === 'SIGNED_OUT') {
        setAuthToken(null);
        setOwner(null);
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, [owner, admin]);

  const handleSignOut = async () => {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
    setAuthToken(null);
    clearTabCache();
    setOwner(null);
    setAdmin(null);
    setAdminOverview(null);
    setAdminSelectedWebsiteId(null);
    setAdminTab('overview');
    setWebsites([]);
    setWebsitesLoaded(false);
    setActiveWebsiteId(null);
    setOverview(null);
    setActiveTab('overview');
    setRecoveryMode(false);
  };

  if (bootingDemo) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#05060A] text-sm text-slate-300">
        Loading SecureBot...
      </div>
    );
  }

  if (!owner && !admin) {
    const isAuthOpen = showAuth || recoveryMode;
    return (
      <div className="relative min-h-screen">
        <Suspense fallback={<div className="fixed inset-0 z-0 pointer-events-none bg-[#e8fbf8]" aria-hidden="true" />}>
          <EmbedFlow3DScene
            scrollProgress={landingProgress}
            authMode={isAuthOpen}
            featureAnchorsRef={featureAnchorsRef}
          />
        </Suspense>
        {!isAuthOpen ? (
          <LandingShowcase
            featureAnchorsRef={featureAnchorsRef}
            onProgressChange={setLandingProgress}
            onEnterAuth={handleEnterAuth}
          />
        ) : (
          <AuthScreen
            portalMode={portalMode}
            onSelectPortal={setPortalMode}
            recoveryMode={recoveryMode}
            onRecoveryComplete={() => setRecoveryMode(false)}
            onBackToShowcase={() => {
              setLandingProgress(0);
              setShowAuth(false);
              window.scrollTo({ top: 0 });
            }}
            onAuthenticated={({ owner: nextOwner }) => {
              setPortalMode('client');
              setBurstLabel('Launching AI Workspace');
              setBurstActive(true);
              setOwner(nextOwner);
            }}
            onAdminAuthenticated={(nextAdmin) => {
              setPortalMode('admin');
              setBurstLabel('Launching Admin Console');
              setBurstActive(true);
              setAdmin(nextAdmin);
            }}
          />
        )}
      </div>
    );
  }

  if (admin) {
    return (
      <>
        <AiBurstTransition
          active={burstActive}
          label={burstLabel}
          onComplete={handleBurstComplete}
        />
        <div className="min-h-screen flex flex-col bg-white text-slate-900 relative workspace-reveal">
          <TopNav
            mode="admin"
            user={admin}
            activeTab={adminTab}
            onSelectTab={(tab) => {
              setAdminTab(tab as AdminTab);
              window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
            }}
            onSignOut={handleSignOut}
            onRefresh={() => void loadAdminOverview()}
            refreshing={loadingAdminOverview}
          />

          <main className="flex-1 w-full mx-auto relative z-20 px-4 lg:px-8 pt-4 lg:pt-8">
            <Suspense fallback={<div className="max-w-4xl mx-auto h-64 rounded-2xl bg-white/80 animate-pulse" />}>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={adminTab}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                >
                  {adminTab === 'overview' && (
                    <AdminOverviewTab
                      overview={adminOverview}
                      loading={loadingAdminOverview}
                      error={adminOverviewError}
                      onRetry={() => void loadAdminOverview()}
                      selectedWebsiteId={adminSelectedWebsiteId}
                      onSelectWebsite={setAdminSelectedWebsiteId}
                      onOpenWidgetTab={(websiteId) => {
                        setAdminSelectedWebsiteId(websiteId);
                        setAdminTab('widget');
                        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
                      }}
                      onClientDeleted={() => void loadAdminOverview()}
                    />
                  )}
                  {adminTab === 'widget' && (
                    <AdminWidgetTab
                      clients={adminOverview?.clients ?? []}
                      selectedWebsiteId={adminSelectedWebsiteId}
                      onSelectWebsite={setAdminSelectedWebsiteId}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            </Suspense>
          </main>
        </div>
      </>
    );
  }

  if (!owner) {
    return null;
  }

  const activeWebsite = websites.find((w) => w.id === activeWebsiteId) ?? null;

  return (
    <>
      <AiBurstTransition
        active={burstActive}
        label={burstLabel}
        onComplete={handleBurstComplete}
      />
      <div className="min-h-screen flex flex-col bg-white text-slate-900 relative workspace-reveal">
        <TopNav
          mode="client"
          user={owner}
          activeTab={activeTab}
          onSelectTab={(tab) => {
            setActiveTab(tab as DashboardTab);
            window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
          }}
          onSignOut={handleSignOut}
          onRefresh={() => {
            if (activeWebsite) void loadOverview(activeWebsite.id);
          }}
          refreshing={loadingOverview}
          websites={websites}
          activeWebsiteId={activeWebsiteId}
          onSelectWebsite={(id) => setActiveWebsiteId(id)}
          onNewWebsite={() => setActiveTab('websites')}
        />

        <main className="flex-1 w-full mx-auto relative z-20 px-4 lg:px-8 pt-4 lg:pt-8">
          <Suspense fallback={<div className="max-w-4xl mx-auto h-64 rounded-2xl bg-white/80 animate-pulse" />}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              >
                {activeTab === 'websites' ? (
                  <WebsitesTab
                    websites={websites}
                    activeWebsiteId={activeWebsiteId}
                    onSelectWebsite={(id) => setActiveWebsiteId(id)}
                    onWebsitesChanged={loadWebsites}
                    onGoToKnowledge={() => setActiveTab('knowledge')}
                  />
                ) : !activeWebsite ? (
                  <div>
                    <TabStageHeader
                      eyebrow="Client Overview"
                      title="Connect your website to"
                      highlight="launch your studio."
                    />
                    <div className="max-w-xl mx-auto -mt-44 relative z-30 pb-12">
                      <section className="bg-white border border-slate-200 rounded-2xl shadow-sm p-10 text-center">
                        <h2 className="text-lg font-semibold text-slate-900">
                          {websitesLoaded ? 'Connect your website' : 'Loading websites...'}
                        </h2>
                        <p className="mt-2 text-sm text-slate-600">
                          Enter your website URL and grant access permission to configure your AI chatbot.
                        </p>
                        <button
                          type="button"
                          onClick={() => setActiveTab('websites')}
                          className="prism-btn mt-5 h-10 px-6 rounded-xl text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                        >
                          <Plus className="w-4 h-4" aria-hidden="true" />
                          Register Website
                        </button>
                      </section>
                    </div>
                    <div className="h-32 w-full mt-4 -mx-4 lg:-mx-8">
                      <RibbonWaveCanvas />
                    </div>
                  </div>
                ) : (
                  <>
                    {activeTab === 'overview' && (
                      <OverviewTab
                        website={activeWebsite}
                        overview={overview}
                        loading={loadingOverview}
                        onNavigate={setActiveTab}
                      />
                    )}
                    {activeTab === 'knowledge' && (
                      <KnowledgeTab
                        website={activeWebsite}
                        onChanged={() => void loadOverview(activeWebsite.id)}
                        onGoToConfig={() => setActiveTab('config')}
                      />
                    )}
                    {activeTab === 'config' && (
                      <ConfigTab
                        website={activeWebsite}
                        ownerEmail={owner.email}
                        onSaved={() => {
                          void loadWebsites();
                          void loadOverview(activeWebsite.id);
                        }}
                        onGoToConversations={() => setActiveTab('conversations')}
                      />
                    )}
                    {activeTab === 'conversations' && <ConversationsTab website={activeWebsite} />}
                  </>
                )}
              </motion.div>
            </AnimatePresence>
          </Suspense>
        </main>
      </div>
    </>
  );
}
