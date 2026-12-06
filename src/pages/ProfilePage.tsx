import { useEffect, useState } from 'react';
import { Plus, Save, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Card, SectionHeader } from '../components/UiPrimitives';
import {
  DEFAULT_RECEIVE_TECHNIQUES,
  DEFAULT_SERVE_TYPES,
  DEFAULT_STROKE_TECHNIQUES,
  GRIP_LABELS,
  PLAY_STYLE_PRESETS,
} from '../constants/tableTennis';
import type { GripType, Handedness, PlayerProfile, TechniqueSide } from '../types/domain';
import { generateId } from '../db/database';

export function ProfilePage() {
  const { profile, saveProfile } = useApp();
  const [form, setForm] = useState<PlayerProfile>(profile);
  const [saving, setSaving] = useState(false);

  // Inputs for tag lists & custom taxonomy
  const [newCommonTech, setNewCommonTech] = useState('');
  const [newStrength, setNewStrength] = useState('');
  const [newServe, setNewServe] = useState('');
  const [newReceive, setNewReceive] = useState('');
  const [newStrokeName, setNewStrokeName] = useState('');
  const [newStrokeSide, setNewStrokeSide] = useState<TechniqueSide>('forehand');
  const [newStrokeCat, setNewStrokeCat] = useState<'attack' | 'control' | 'defense'>('attack');

  useEffect(() => {
    setForm(profile);
  }, [profile]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveProfile(form);
    } finally {
      setSaving(false);
    }
  };

  const addTag = (field: 'commonTechniques' | 'strengths' | 'customServeTypes' | 'customReceiveTechniques', value: string, clear: () => void) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    if (form[field].includes(trimmed)) {
      clear();
      return;
    }
    setForm({ ...form, [field]: [...form[field], trimmed] });
    clear();
  };

  const removeTag = (field: 'commonTechniques' | 'strengths' | 'customServeTypes' | 'customReceiveTechniques', value: string) => {
    setForm({ ...form, [field]: form[field].filter((v) => v !== value) });
  };

  const addCustomStroke = () => {
    const trimmed = newStrokeName.trim();
    if (!trimmed) return;
    if (form.customStrokeTechniques.some((t) => t.name === trimmed)) {
      setNewStrokeName('');
      return;
    }
    setForm({
      ...form,
      customStrokeTechniques: [
        ...form.customStrokeTechniques,
        {
          id: generateId('tech'),
          name: trimmed,
          side: newStrokeSide,
          category: newStrokeCat,
        },
      ],
    });
    setNewStrokeName('');
  };

  const removeCustomStroke = (id: string) => {
    setForm({
      ...form,
      customStrokeTechniques: form.customStrokeTechniques.filter((t) => t.id !== id),
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            个人技术档案
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            配置持拍方式、打法器材与自定义技术分类，系统将自动适配横板、直板横打及传统直板推挡体系
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium bg-[#0F2A4A] hover:bg-[#173B66] text-white dark:bg-sky-500 dark:hover:bg-sky-400 dark:text-slate-950 transition-colors cursor-pointer disabled:opacity-60"
        >
          <Save className="w-4 h-4" />
          {saving ? '保存中...' : '保存档案'}
        </button>
      </div>

      {/* Basic Info & Grip */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="p-5 space-y-4">
          <SectionHeader title="基础持拍与打法特点" subtitle="用于技术分类适配与分析报告口径" />

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              球友昵称 / 姓名
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="例如：陈明"
              className="w-full px-3 py-2 text-sm rounded-md border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                持拍手
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(['right', 'left'] as Handedness[]).map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => setForm({ ...form, handedness: h })}
                    className={`py-2 px-3 rounded-md text-sm font-medium border transition-colors cursor-pointer ${
                      form.handedness === h
                        ? 'bg-[#0F2A4A] text-white border-[#0F2A4A] dark:bg-sky-500 dark:text-slate-950 dark:border-sky-500'
                        : 'border-[#DCE3EC] dark:border-[#243757] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {h === 'right' ? '右手持拍' : '左手持拍'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                握拍与反手体系
              </label>
              <select
                value={form.grip}
                onChange={(e) => setForm({ ...form, grip: e.target.value as GripType })}
                className="w-full px-3 py-2 text-sm rounded-md border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220] text-slate-900 dark:text-slate-100"
              >
                {(Object.keys(GRIP_LABELS) as GripType[]).map((g) => (
                  <option key={g} value={g}>
                    {GRIP_LABELS[g]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              主要打法风格（可从预设选择或直接编辑）
            </label>
            <input
              type="text"
              value={form.playStyle}
              onChange={(e) => setForm({ ...form, playStyle: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-md border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220] text-slate-900 dark:text-slate-100"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {PLAY_STYLE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setForm({ ...form, playStyle: preset })}
                  className={`px-2.5 py-1 rounded text-xs transition-colors cursor-pointer ${
                    form.playStyle === preset
                      ? 'bg-emerald-700 text-white dark:bg-emerald-500 dark:text-slate-950'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        </Card>

        {/* Equipment */}
        <Card className="p-5 space-y-4">
          <SectionHeader title="底板与胶皮配置" subtitle="记录当前主力球拍配置与换胶备忘" />

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              底板型号
            </label>
            <input
              type="text"
              value={form.equipment.blade}
              onChange={(e) =>
                setForm({ ...form, equipment: { ...form.equipment, blade: e.target.value } })
              }
              placeholder="例如：蝴蝶 Viscaria / 红双喜狂飙龙5 / 斯帝卡 CL"
              className="w-full px-3 py-2 text-sm rounded-md border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220] text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                正手胶皮
              </label>
              <input
                type="text"
                value={form.equipment.forehandRubber}
                onChange={(e) =>
                  setForm({
                    ...form,
                    equipment: { ...form.equipment, forehandRubber: e.target.value },
                  })
                }
                placeholder="例如：狂飙3 39度 2.1mm"
                className="w-full px-3 py-2 text-sm rounded-md border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220] text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                反手胶皮
              </label>
              <input
                type="text"
                value={form.equipment.backhandRubber}
                onChange={(e) =>
                  setForm({
                    ...form,
                    equipment: { ...form.equipment, backhandRubber: e.target.value },
                  })
                }
                placeholder="例如：Dignics 05 / T05 / 生胶 / 单面无"
                className="w-full px-3 py-2 text-sm rounded-md border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220] text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              器材与训练备忘
            </label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="例如：近期重点提升反手相持稳定性，每月更换一次正手胶皮..."
              className="w-full px-3 py-2 text-sm rounded-md border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220] text-slate-900 dark:text-slate-100"
            />
          </div>
        </Card>
      </div>

      {/* Common Techniques & Personal Strengths */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="p-5">
          <SectionHeader title="常用核心技术" subtitle="标记你比赛中最常使用的主力技术" />
          <div className="flex gap-2 mb-3">
            <input
              type="text"
              value={newCommonTech}
              onChange={(e) => setNewCommonTech(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addTag('commonTechniques', newCommonTech, () => setNewCommonTech(''));
                }
              }}
              placeholder="添加常用技术，如：直板横打、推挡变线"
              className="flex-1 px-3 py-1.5 text-sm rounded-md border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
            />
            <button
              type="button"
              onClick={() => addTag('commonTechniques', newCommonTech, () => setNewCommonTech(''))}
              className="px-3 py-1.5 rounded-md text-sm font-medium bg-slate-900 text-white dark:bg-slate-700 hover:opacity-90 cursor-pointer"
            >
              添加
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {form.commonTechniques.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
              >
                {tag}
                <button
                  type="button"
                  onClick={() => removeTag('commonTechniques', tag)}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <SectionHeader title="个人技术优势" subtitle="自我认知的技术特长，便于与客观比赛数据对照验证" />
          <div className="flex gap-2 mb-3">
            <input
              type="text"
              value={newStrength}
              onChange={(e) => setNewStrength(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addTag('strengths', newStrength, () => setNewStrength(''));
                }
              }}
              placeholder="添加个人优势，如：侧身正手抢冲、勾手发球隐蔽性"
              className="flex-1 px-3 py-1.5 text-sm rounded-md border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
            />
            <button
              type="button"
              onClick={() => addTag('strengths', newStrength, () => setNewStrength(''))}
              className="px-3 py-1.5 rounded-md text-sm font-medium bg-slate-900 text-white dark:bg-slate-700 hover:opacity-90 cursor-pointer"
            >
              添加
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {form.strengths.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60"
              >
                {tag}
                <button
                  type="button"
                  onClick={() => removeTag('strengths', tag)}
                  className="text-emerald-600/70 hover:text-emerald-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        </Card>
      </div>

      {/* Custom Technical Taxonomy */}
      <Card className="p-5 space-y-5">
        <SectionHeader
          title="自定义技术分类"
          subtitle="系统已内置完整横板/直板/削球技术库，你可在此扩充专属发球、接发球及相持技术，保存后立即在逐分记录和分析页生效"
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Custom Serves */}
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              自定义发球方式（内置：{DEFAULT_SERVE_TYPES.join('、')}）
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newServe}
                onChange={(e) => setNewServe(e.target.value)}
                placeholder="如：高抛正手发球、砍式发球"
                className="flex-1 px-3 py-1.5 text-sm rounded-md border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
              />
              <button
                type="button"
                onClick={() => addTag('customServeTypes', newServe, () => setNewServe(''))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-sm font-medium border border-[#DCE3EC] dark:border-[#243757] hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                新增
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {form.customServeTypes.length === 0 ? (
                <span className="text-xs text-slate-400">暂无自定义发球</span>
              ) : (
                form.customServeTypes.map((s) => (
                  <span
                    key={s}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-800/60"
                  >
                    {s}
                    <button
                      type="button"
                      onClick={() => removeTag('customServeTypes', s)}
                      className="cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))
              )}
            </div>
          </div>

          {/* Custom Receives */}
          <div className="space-y-2.5">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              自定义接发球技术（内置：{DEFAULT_RECEIVE_TECHNIQUES.slice(0, 6).join('、')}等）
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newReceive}
                onChange={(e) => setNewReceive(e.target.value)}
                placeholder="如：长胶刮打、正手撇拉、直板反面拧"
                className="flex-1 px-3 py-1.5 text-sm rounded-md border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
              />
              <button
                type="button"
                onClick={() => addTag('customReceiveTechniques', newReceive, () => setNewReceive(''))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-sm font-medium border border-[#DCE3EC] dark:border-[#243757] hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                新增
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {form.customReceiveTechniques.length === 0 ? (
                <span className="text-xs text-slate-400">暂无自定义接发球技术</span>
              ) : (
                form.customReceiveTechniques.map((s) => (
                  <span
                    key={s}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-800/60"
                  >
                    {s}
                    <button
                      type="button"
                      onClick={() => removeTag('customReceiveTechniques', s)}
                      className="cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Custom Stroke Techniques */}
        <div className="pt-4 border-t border-[#DCE3EC] dark:border-[#1F3150] space-y-3">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            自定义击球/相持技术（内置 {DEFAULT_STROKE_TECHNIQUES.length} 项，含直板横打、推挡、侧拐弧圈等）
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <input
              type="text"
              value={newStrokeName}
              onChange={(e) => setNewStrokeName(e.target.value)}
              placeholder="技术名称，如：加力推挡、长胶拱"
              className="sm:col-span-2 px-3 py-1.5 text-sm rounded-md border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
            />
            <select
              value={newStrokeSide}
              onChange={(e) => setNewStrokeSide(e.target.value as TechniqueSide)}
              className="px-3 py-1.5 text-sm rounded-md border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
            >
              <option value="forehand">归类：正手体系</option>
              <option value="backhand">归类：反手体系</option>
              <option value="neutral">归类：中性/综合</option>
            </select>
            <div className="flex gap-2">
              <select
                value={newStrokeCat}
                onChange={(e) =>
                  setNewStrokeCat(e.target.value as 'attack' | 'control' | 'defense')
                }
                className="flex-1 px-2.5 py-1.5 text-sm rounded-md border border-[#DCE3EC] dark:border-[#243757] bg-white dark:bg-[#0B1220]"
              >
                <option value="attack">进攻</option>
                <option value="control">控制</option>
                <option value="defense">防守</option>
              </select>
              <button
                type="button"
                onClick={addCustomStroke}
                className="px-3 py-1.5 rounded-md text-sm font-medium bg-[#0F2A4A] text-white dark:bg-sky-500 dark:text-slate-950 cursor-pointer"
              >
                添加
              </button>
            </div>
          </div>

          {form.customStrokeTechniques.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {form.customStrokeTechniques.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between px-3 py-2 rounded-md bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs"
                >
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {t.name}
                    </span>
                    <span className="ml-2 text-slate-500 dark:text-slate-400">
                      {t.side === 'forehand' ? '正手' : t.side === 'backhand' ? '反手' : '综合'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeCustomStroke(t.id)}
                    className="text-slate-400 hover:text-[#D95D39] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
