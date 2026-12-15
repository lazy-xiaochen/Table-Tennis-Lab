import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type {
  AppSettings,
  DrillType,
  ExportBundle,
  MatchRecord,
  PageRoute,
  PlayerProfile,
  PointRecord,
  TrainingSession,
} from '../types/domain';
import { createDefaultSettings, repository } from '../db/database';
import { createDefaultProfile } from '../constants/tableTennis';
import { buildDemoDataset } from '../data/demoData';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'info' | 'success' | 'warning' | 'error';
  undoAction?: () => Promise<void> | void;
}

interface AppContextValue {
  loading: boolean;
  isDark: boolean;
  route: PageRoute;
  trainingPreselect: DrillType | null;
  navigate: (route: PageRoute, options?: { drillType?: DrillType }) => void;
  profile: PlayerProfile;
  settings: AppSettings;
  allMatches: MatchRecord[];
  allPoints: PointRecord[];
  allTrainings: TrainingSession[];
  /** 按 showDemoData 过滤后的活跃数据（演示数据与真实数据严格区分） */
  activeMatches: MatchRecord[];
  activePoints: PointRecord[];
  activeTrainings: TrainingSession[];
  hasDemoRecordsInDb: boolean;
  toast: ToastMessage | null;
  showToast: (
    text: string,
    tone?: ToastMessage['tone'],
    undoAction?: () => Promise<void> | void,
  ) => void;
  dismissToast: () => void;
  saveProfile: (profile: PlayerProfile) => Promise<void>;
  updateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  saveMatch: (match: MatchRecord) => Promise<MatchRecord>;
  deleteMatch: (matchId: string) => Promise<void>;
  savePoint: (point: PointRecord) => Promise<PointRecord>;
  deletePoint: (pointId: string) => Promise<void>;
  saveTraining: (session: TrainingSession) => Promise<TrainingSession>;
  deleteTraining: (id: string) => Promise<void>;
  loadDemoData: () => Promise<void>;
  clearDemoData: () => Promise<void>;
  clearAllUserData: () => Promise<void>;
  importBundle: (
    bundle: ExportBundle,
    mode: 'replace' | 'merge',
  ) => Promise<{ matchesImported: number; pointsImported: number; trainingsImported: number }>;
  refreshAll: () => Promise<void>;
}

const VALID_ROUTES = new Set<PageRoute>([
  'dashboard',
  'matches',
  'training',
  'analysis',
  'report',
  'telemetry',
  'profile',
  'settings',
]);

function parseHashRoute(): PageRoute {
  const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0] as PageRoute;
  return VALID_ROUTES.has(raw) ? raw : 'dashboard';
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [route, setRoute] = useState<PageRoute>(parseHashRoute);
  const [trainingPreselect, setTrainingPreselect] = useState<DrillType | null>(null);
  const [profile, setProfile] = useState<PlayerProfile>(createDefaultProfile);
  const [settings, setSettings] = useState<AppSettings>(createDefaultSettings);
  const [allMatches, setAllMatches] = useState<MatchRecord[]>([]);
  const [allPoints, setAllPoints] = useState<PointRecord[]>([]);
  const [allTrainings, setAllTrainings] = useState<TrainingSession[]>([]);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false,
  );

  const showToast = useCallback(
    (
      text: string,
      tone: ToastMessage['tone'] = 'info',
      undoAction?: () => Promise<void> | void,
    ) => {
      const id = String(Date.now());
      setToast({ id, text, tone, undoAction });
    },
    [],
  );

  const dismissToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast((prev) => (prev?.id === toast.id ? null : prev));
    }, toast.undoAction ? 6500 : 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Listen to hash changes
  useEffect(() => {
    const onHashChange = () => setRoute(parseHashRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Listen to OS theme preference
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const isDark = settings.theme === 'dark' || (settings.theme === 'system' && systemDark);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  const refreshAll = useCallback(async () => {
    const [p, s, m, pts, tr] = await Promise.all([
      repository.getProfile(),
      repository.getSettings(),
      repository.listMatches(),
      repository.listPoints(),
      repository.listTrainings(),
    ]);
    setProfile(p);
    setSettings(s);
    setAllMatches(m);
    setAllPoints(pts);
    setAllTrainings(tr);
  }, []);

  useEffect(() => {
    refreshAll()
      .catch((err) => {
        console.error('Failed to initialize IndexedDB:', err);
        showToast('本地数据库初始化异常，请检查浏览器存储权限', 'error');
      })
      .finally(() => setLoading(false));
  }, [refreshAll, showToast]);

  const navigate = useCallback((target: PageRoute, options?: { drillType?: DrillType }) => {
    if (options?.drillType) {
      setTrainingPreselect(options.drillType);
    }
    window.location.hash = `#/${target}`;
    setRoute(target);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const saveProfile = useCallback(
    async (next: PlayerProfile) => {
      const saved = await repository.saveProfile(next);
      setProfile(saved);
      showToast('个人技术档案已保存', 'success');
    },
    [showToast],
  );

  const updateSettings = useCallback(async (partial: Partial<AppSettings>) => {
    const saved = await repository.saveSettings(partial);
    setSettings(saved);
  }, []);

  const saveMatch = useCallback(async (match: MatchRecord) => {
    const saved = await repository.saveMatch(match);
    const list = await repository.listMatches();
    setAllMatches(list);
    return saved;
  }, []);

  const deleteMatch = useCallback(
    async (matchId: string) => {
      const targetMatch = allMatches.find((m) => m.id === matchId);
      const relatedPoints = allPoints.filter((p) => p.matchId === matchId);
      await repository.deleteMatch(matchId);
      const [mList, pList] = await Promise.all([
        repository.listMatches(),
        repository.listPoints(),
      ]);
      setAllMatches(mList);
      setAllPoints(pList);

      if (targetMatch) {
        showToast(`已删除与「${targetMatch.opponent}」的比赛记录`, 'warning', async () => {
          await repository.saveMatch(targetMatch);
          for (const pt of relatedPoints) {
            await repository.savePoint(pt);
          }
          await refreshAll();
          showToast('已撤销删除并恢复比赛及逐分数据', 'success');
        });
      }
    },
    [allMatches, allPoints, refreshAll, showToast],
  );

  const savePoint = useCallback(async (point: PointRecord) => {
    const saved = await repository.savePoint(point);
    const list = await repository.listPoints();
    setAllPoints(list);
    return saved;
  }, []);

  const deletePoint = useCallback(
    async (pointId: string) => {
      const target = allPoints.find((p) => p.id === pointId);
      await repository.deletePoint(pointId);
      const list = await repository.listPoints();
      setAllPoints(list);

      if (target) {
        showToast(`已删除第 ${target.gameNumber} 局第 ${target.pointIndex} 分`, 'warning', async () => {
          await repository.savePoint(target);
          const refreshed = await repository.listPoints();
          setAllPoints(refreshed);
          showToast('已恢复该逐分记录', 'success');
        });
      }
    },
    [allPoints, showToast],
  );

  const saveTraining = useCallback(async (session: TrainingSession) => {
    const saved = await repository.saveTraining(session);
    const list = await repository.listTrainings();
    setAllTrainings(list);
    return saved;
  }, []);

  const deleteTraining = useCallback(
    async (id: string) => {
      const target = allTrainings.find((t) => t.id === id);
      await repository.deleteTraining(id);
      const list = await repository.listTrainings();
      setAllTrainings(list);
      if (target) {
        showToast(`已删除训练记录「${target.title}」`, 'warning', async () => {
          await repository.saveTraining(target);
          setAllTrainings(await repository.listTrainings());
          showToast('已撤销删除', 'success');
        });
      }
    },
    [allTrainings, showToast],
  );

  const loadDemoData = useCallback(async () => {
    const demo = buildDemoDataset();
    await repository.loadDemoData(demo);
    await refreshAll();
    showToast('已载入独立演示数据（所有演示条目均带有「演示」标识）', 'success');
  }, [refreshAll, showToast]);

  const clearDemoData = useCallback(async () => {
    await repository.clearDemoData();
    await refreshAll();
    showToast('已清除全部演示数据，真实用户数据完好保留', 'info');
  }, [refreshAll, showToast]);

  const clearAllUserData = useCallback(async () => {
    await repository.clearAllUserData();
    await refreshAll();
    showToast('已清空全部比赛、逐分及训练数据', 'warning');
  }, [refreshAll, showToast]);

  const importBundle = useCallback(
    async (bundle: ExportBundle, mode: 'replace' | 'merge') => {
      const res = await repository.importBundle(bundle, mode);
      await refreshAll();
      return res;
    },
    [refreshAll],
  );

  const hasDemoRecordsInDb = useMemo(
    () =>
      allMatches.some((m) => m.isDemo) ||
      allPoints.some((p) => p.isDemo) ||
      allTrainings.some((t) => t.isDemo),
    [allMatches, allPoints, allTrainings],
  );

  const activeMatches = useMemo(
    () => allMatches.filter((m) => settings.showDemoData || !m.isDemo),
    [allMatches, settings.showDemoData],
  );

  const activePoints = useMemo(
    () => allPoints.filter((p) => settings.showDemoData || !p.isDemo),
    [allPoints, settings.showDemoData],
  );

  const activeTrainings = useMemo(
    () => allTrainings.filter((t) => settings.showDemoData || !t.isDemo),
    [allTrainings, settings.showDemoData],
  );

  const value: AppContextValue = {
    loading,
    isDark,
    route,
    trainingPreselect,
    navigate,
    profile,
    settings,
    allMatches,
    allPoints,
    allTrainings,
    activeMatches,
    activePoints,
    activeTrainings,
    hasDemoRecordsInDb,
    toast,
    showToast,
    dismissToast,
    saveProfile,
    updateSettings,
    saveMatch,
    deleteMatch,
    savePoint,
    deletePoint,
    saveTraining,
    deleteTraining,
    loadDemoData,
    clearDemoData,
    clearAllUserData,
    importBundle,
    refreshAll,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
