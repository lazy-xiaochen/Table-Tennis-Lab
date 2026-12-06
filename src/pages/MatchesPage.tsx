import { useMemo, useState } from 'react';
import {
  ClipboardList,
  Edit3,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { GameScore, MatchFormat, MatchRecord, MatchType } from '../types/domain';
import { MATCH_FORMAT_LABELS, MATCH_TYPE_LABELS } from '../constants/tableTennis';
import { generateId } from '../db/database';
import { Card, ConfirmDialog, EmptyState } from '../components/UiPrimitives';
import { PointRecorder } from '../components/PointRecorder';

export function MatchesPage() {
  const {
    activeMatches,
    activePoints,
    saveMatch,
    deleteMatch,
    loadDemoData,
    showToast,
  } = useApp();

  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingMatch, setEditingMatch] = useState<MatchRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MatchRecord | null>(null);

  // Filters
  const [searchText, setSearchText] = useState('');
  const [filterType, setFilterType] = useState<MatchType | 'all'>('all');
  const [filterResult, setFilterResult] = useState<'all' | 'win' | 'loss'>('all');

  // Form fields
  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(today);
  const [opponent, setOpponent] = useState('');
  const [opponentStyle, setOpponentStyle] = useState('');
  const [matchType, setMatchType] = useState<MatchType>('club_league');
  const [format, setFormat] = useState<MatchFormat>('bo5');
  const [games, setGames] = useState<GameScore[]>([
    { gameNumber: 1, selfScore: 11, opponentScore: 8 },
    { gameNumber: 2, selfScore: 9, opponentScore: 11 },
    { gameNumber: 3, selfScore: 11, opponentScore: 7 },
  ]);
  const [notes, setNotes] = useState('');

  const openNewMatchForm = () => {
    setEditingMatch(null);
    setDate(new Date().toISOString().slice(0, 10));
    setOpponent('');
    setOpponentStyle('');
    setMatchType('club_league');
    setFormat('bo5');
    setGames([
      { gameNumber: 1, selfScore: 11, opponentScore: 8 },
      { gameNumber: 2, selfScore: 11, opponentScore: 9 },
      { gameNumber: 3, selfScore: 11, opponentScore: 7 },
    ]);
    setNotes('');
    setShowForm(true);
  };

  const openEditMatchForm = (m: MatchRecord) => {
    setEditingMatch(m);
    setDate(m.date);
    setOpponent(m.opponent);
    setOpponentStyle(m.opponentStyle ?? '');
    setMatchType(m.matchType);
    setFormat(m.format);
    setGames(
      m.games.length > 0
        ? m.games
        : [{ gameNumber: 1, selfScore: 0, opponentScore: 0 }],
    );
    setNotes(m.notes);
    setShowForm(true);
  };

  const handleSaveMatch = async (enterPointsAfter = false) => {
    if (!opponent.trim()) {
      showToast('请输入对手姓名或称呼', 'error');
      return;
    }
    const selfWon = games.filter((g) => g.selfScore > g.opponentScore).length;
    const oppWon = games.filter((g) => g.opponentScore > g.selfScore).length;

    const now = new Date().toISOString();
    const record: MatchRecord = {
      id: editingMatch ? editingMatch.id : generateId('match'),
      date,
      opponent: opponent.trim(),
      opponentStyle: opponentStyle.trim() || undefined,
      matchType,
      format,
      games: games.map((g, idx) => ({ ...g, gameNumber: idx + 1 })),
      selfGamesWon: selfWon,
      opponentGamesWon: oppWon,
      result: selfWon >= oppWon ? 'win' : 'loss',
      notes: notes.trim(),
      isDemo: editingMatch?.isDemo ?? false,
      createdAt: editingMatch?.createdAt ?? now,
      updatedAt: now,
    };

    const saved = await saveMatch(record);
    setShowForm(false);
    showToast(editingMatch ? '比赛信息已更新' : '新比赛已保存至本地数据库', 'success');
    if (enterPointsAfter) {
      setSelectedMatchId(saved.id);
    }
  };

  const filteredMatches = useMemo(() => {
    return activeMatches.filter((m) => {
      if (filterType !== 'all' && m.matchType !== filterType) return false;
      if (filterResult !== 'all' && m.result !== filterResult) return false;
      if (searchText.trim()) {
        const q = searchText.trim().toLowerCase();
        const hit =
          m.opponent.toLowerCase().includes(q) ||
          (m.opponentStyle ?? '').toLowerCase().includes(q) ||
          m.notes.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [activeMatches, filterType, filterResult, searchText]);

  const activeSelectedMatch = activeMatches.find((m) => m.id === selectedMatchId) ?? null;

  if (activeSelectedMatch) {
    return (
      <PointRecorder
        match={activeSelectedMatch}
        onBack={() => setSelectedMatchId(null)}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            比赛记录与逐分复盘
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            管理每场对局比分，并支持快速或详细逐分记录，实时联动所有技术分析图表
          </p>
        </div>
        <button
          type="button"
          onClick={openNewMatchForm}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-semibold bg-[#0F2A4A] hover:bg-[#173B66] text-white dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-slate-950 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          新增比赛记录
        </button>
      </div>

      {/* Match Creation / Edit Form Drawer */}
      {showForm && (
        <Card className="p-5 border-2 border-[#0F2A4A]/20 dark:border-sky-500/30 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {editingMatch ? '编辑比赛信息' : '记录新比赛'}
            </h2>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                对手姓名 *
              </label>
              <input
                type="text"
                value={opponent}
                onChange={(e) => setOpponent(e.target.value)}
                placeholder="例如：林晓峰"
                className="w-full px-3 py-2 text-sm rounded-md border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                对手打法特点（选填）
              </label>
              <input
                type="text"
                value={opponentStyle}
                onChange={(e) => setOpponentStyle(e.target.value)}
                placeholder="如：右手横板两面弧圈"
                className="w-full px-3 py-2 text-sm rounded-md border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                比赛日期
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-md border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  比赛性质
                </label>
                <select
                  value={matchType}
                  onChange={(e) => setMatchType(e.target.value as MatchType)}
                  className="w-full px-2 py-2 text-sm rounded-md border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
                >
                  {(Object.keys(MATCH_TYPE_LABELS) as MatchType[]).map((mt) => (
                    <option key={mt} value={mt}>
                      {MATCH_TYPE_LABELS[mt]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  赛制
                </label>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value as MatchFormat)}
                  className="w-full px-2 py-2 text-sm rounded-md border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
                >
                  {(Object.keys(MATCH_FORMAT_LABELS) as MatchFormat[]).map((f) => (
                    <option key={f} value={f}>
                      {MATCH_FORMAT_LABELS[f]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Game-by-Game Score Editor */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                逐局比分（自动计算大比分与胜负）
              </span>
              <button
                type="button"
                onClick={() =>
                  setGames([
                    ...games,
                    { gameNumber: games.length + 1, selfScore: 11, opponentScore: 8 },
                  ])
                }
                className="text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
              >
                + 添加一局
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {games.map((g, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-2 p-2.5 rounded-md bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700"
                >
                  <span className="text-xs font-semibold text-slate-500 w-12 shrink-0">
                    第 {idx + 1} 局
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={99}
                    value={g.selfScore}
                    onChange={(e) => {
                      const val = Math.max(0, parseInt(e.target.value || '0', 10));
                      setGames(games.map((x, i) => (i === idx ? { ...x, selfScore: val } : x)));
                    }}
                    aria-label={`第 ${idx + 1} 局我方得分`}
                    className="w-16 px-2 py-1 text-center text-sm font-semibold tabular-nums rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1220]"
                  />
                  <span className="text-slate-400 font-bold">:</span>
                  <input
                    type="number"
                    min={0}
                    max={99}
                    value={g.opponentScore}
                    onChange={(e) => {
                      const val = Math.max(0, parseInt(e.target.value || '0', 10));
                      setGames(
                        games.map((x, i) => (i === idx ? { ...x, opponentScore: val } : x)),
                      );
                    }}
                    aria-label={`第 ${idx + 1} 局对手得分`}
                    className="w-16 px-2 py-1 text-center text-sm font-semibold tabular-nums rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#0B1220]"
                  />
                  {games.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setGames(games.filter((_, i) => i !== idx))}
                      className="ml-auto text-slate-400 hover:text-[#D95D39] cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              赛后复盘备注（选填）
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="记录战术得失、关键局走势、对手发球特点等..."
              className="w-full px-3 py-2 text-sm rounded-md border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
            />
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-md text-sm font-medium border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              onClick={() => void handleSaveMatch(false)}
              className="px-4 py-2 rounded-md text-sm font-medium border border-[#0F2A4A] text-[#0F2A4A] dark:border-sky-400 dark:text-sky-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              仅保存比分
            </button>
            <button
              type="button"
              onClick={() => void handleSaveMatch(true)}
              className="px-4 py-2 rounded-md text-sm font-semibold bg-[#0F2A4A] hover:bg-[#173B66] text-white dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-slate-950 cursor-pointer"
            >
              保存并进入逐分记录
            </button>
          </div>
        </Card>
      )}

      {/* Search & Filter Bar */}
      {activeMatches.length > 0 && (
        <Card className="p-3.5 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="搜索对手、打法或备注..."
              className="w-full pl-9 pr-3 py-1.5 text-sm rounded-md border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
            />
          </div>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as MatchType | 'all')}
            className="px-3 py-1.5 text-sm rounded-md border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
          >
            <option value="all">全部性质</option>
            {(Object.keys(MATCH_TYPE_LABELS) as MatchType[]).map((mt) => (
              <option key={mt} value={mt}>
                {MATCH_TYPE_LABELS[mt]}
              </option>
            ))}
          </select>
          <select
            value={filterResult}
            onChange={(e) => setFilterResult(e.target.value as 'all' | 'win' | 'loss')}
            className="px-3 py-1.5 text-sm rounded-md border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
          >
            <option value="all">全部胜负</option>
            <option value="win">仅看胜场</option>
            <option value="loss">仅看负场</option>
          </select>
        </Card>
      )}

      {/* Matches List or Empty State */}
      {activeMatches.length === 0 ? (
        <EmptyState
          title="尚未记录任何比赛"
          description="点击下方按钮添加你的第一场真实比赛（支持快速比分录入与逐分复盘），或载入独立演示数据提前体验完整统计图表。"
          primaryLabel="新增第一场比赛"
          onPrimary={openNewMatchForm}
          secondaryLabel="载入独立演示数据体验"
          onSecondary={() => void loadDemoData()}
        />
      ) : filteredMatches.length === 0 ? (
        <Card className="p-8 text-center text-sm text-slate-500">
          没有匹配当前筛选条件的比赛记录。
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredMatches.map((m) => {
            const ptCount = activePoints.filter((p) => p.matchId === m.id).length;
            return (
              <Card key={m.id} className="p-4 hover:border-slate-300 dark:hover:border-slate-600 transition-colors">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-bold ${
                          m.result === 'win'
                            ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-orange-50 text-[#C14927] dark:bg-orange-950/60 dark:text-orange-300'
                        }`}
                      >
                        {m.result === 'win' ? '胜' : '负'} {m.selfGamesWon}:{m.opponentGamesWon}
                      </span>
                      <span className="font-bold text-base text-slate-900 dark:text-white">
                        vs {m.opponent}
                      </span>
                      {m.isDemo && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200">
                          演示数据
                        </span>
                      )}
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {m.date} · {MATCH_TYPE_LABELS[m.matchType]} · {MATCH_FORMAT_LABELS[m.format]}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                      <span>
                        逐局：{m.games.map((g) => `${g.selfScore}-${g.opponentScore}`).join(' / ')}
                      </span>
                      {m.opponentStyle && (
                        <span className="text-slate-400">· 对手：{m.opponentStyle}</span>
                      )}
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium">
                        逐分记录 {ptCount} 分
                      </span>
                    </div>

                    {m.notes && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                        {m.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSelectedMatchId(m.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold bg-[#0F2A4A] hover:bg-[#173B66] text-white dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-slate-950 cursor-pointer"
                    >
                      <ClipboardList className="w-3.5 h-3.5" />
                      逐分记录 ({ptCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditMatchForm(m)}
                      aria-label="编辑比赛"
                      className="p-2 rounded-md border border-[#DCE3EC] dark:border-[#243757] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(m)}
                      aria-label="删除比赛"
                      className="p-2 rounded-md border border-[#DCE3EC] dark:border-[#243757] text-slate-500 hover:text-[#D95D39] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="确认删除比赛记录？"
        message={`将同时删除与「${deleteTarget?.opponent ?? ''}」比赛及其关联的全部逐分数据（删除后可通过底部提示条即时撤销）。`}
        onConfirm={() => {
          if (deleteTarget) {
            void deleteMatch(deleteTarget.id);
          }
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
