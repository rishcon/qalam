import React, { useCallback, useMemo, useState } from 'react';
import {
  addEdge,
  Background,
  Controls,
  Handle,
  Position,
  ReactFlow,
  type Connection,
  type Edge,
  type EdgeChangeset,
  type Node,
  type NodeChangeset,
  type NodeProps,
} from '@xyflow/react';
import { BookOpen, Calendar, GitBranch, Layers, Plus, StickyNote, Trash2 } from 'lucide-react';
import { useQalamStore } from '../../store/useQalamStore';
import type { Book, StoryEdge, StoryNode, StoryNodeData, TimelineEvent } from '../../types/qalam';
import { QButton, QEmptyState, QModal, QSegmentedControl } from '../ui/Primitives';

interface StoryViewProps {
  book: Book;
  isMobile: boolean;
}

const StoryCardNode: React.FC<NodeProps> = ({ data }) => {
  const d = data as StoryNodeData & { storylineColor?: string; chapterTitle?: string };
  return (
    <div className="w-[240px] rounded-[12px] bg-[var(--q-surface)] border border-[var(--q-divider)] shadow-[var(--q-shadow-sm)] p-3.5 text-left">
      <Handle type="target" position={Position.Left} className="!w-2.5 !h-2.5 !bg-[var(--q-accent)] !border-none" />
      <div className="flex items-center justify-between gap-2 mb-1.5">
        {d.dateLabel ? (
          <span className="text-[11px] font-medium text-[var(--q-text-secondary)] truncate">
            {d.dateLabel}
          </span>
        ) : (
          <span className="text-[11px] text-[var(--q-text-secondary)]">Сцена</span>
        )}
        {d.storylineColor && (
          <span
            style={{ backgroundColor: d.storylineColor }}
            className="w-2 h-2 rounded-full shrink-0"
          />
        )}
      </div>
      <p className="text-[14px] font-semibold text-[var(--q-text)] leading-snug">{d.title}</p>
      {d.body && (
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--q-text-secondary)] line-clamp-3">
          {d.body}
        </p>
      )}
      {d.chapterTitle && (
        <p className="mt-2.5 pt-2 border-t border-[var(--q-divider)] text-[11.5px] text-[var(--q-accent)] truncate flex items-center gap-1">
          <BookOpen className="w-3 h-3 shrink-0" />
          <span className="truncate">{d.chapterTitle}</span>
        </p>
      )}
      <Handle type="source" position={Position.Right} className="!w-2.5 !h-2.5 !bg-[var(--q-accent)] !border-none" />
    </div>
  );
};

const StoryNoteNode: React.FC<NodeProps> = ({ data }) => {
  const d = data as StoryNodeData;
  return (
    <div className="w-[210px] rounded-[12px] bg-[#FEF9E7] dark:bg-[#2C281B] border border-amber-500/20 shadow-[var(--q-shadow-sm)] p-3.5 text-left">
      <Handle type="target" position={Position.Left} className="!w-2 !h-2 !bg-amber-500 !border-none" />
      <p className="text-[13px] font-semibold text-[var(--q-text)]">{d.title}</p>
      {d.body && (
        <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--q-text)]/80 whitespace-pre-wrap">
          {d.body}
        </p>
      )}
      <Handle type="source" position={Position.Right} className="!w-2 !h-2 !bg-amber-500 !border-none" />
    </div>
  );
};

const StoryGroupNode: React.FC<NodeProps> = ({ data }) => {
  const d = data as StoryNodeData;
  return (
    <div className="w-full h-full rounded-[18px] bg-[var(--q-surface-secondary)]/45 border border-dashed border-[var(--q-divider)] p-4">
      <p className="text-[13.5px] font-semibold text-[var(--q-text)]">{d.title}</p>
      {d.body && <p className="text-[12px] text-[var(--q-text-secondary)] mt-0.5">{d.body}</p>}
    </div>
  );
};

const nodeTypes = {
  storyCard: StoryCardNode,
  storyNote: StoryNoteNode,
  storyGroup: StoryGroupNode,
};

export const StoryView: React.FC<StoryViewProps> = ({ book }) => {
  const setStoryNodes = useQalamStore((s) => s.setStoryNodes);
  const setStoryEdges = useQalamStore((s) => s.setStoryEdges);
  const addStoryline = useQalamStore((s) => s.addStoryline);
  const addTimelineEvent = useQalamStore((s) => s.addTimelineEvent);
  const updateTimelineEvent = useQalamStore((s) => s.updateTimelineEvent);
  const deleteTimelineEvent = useQalamStore((s) => s.deleteTimelineEvent);
  const setActiveSection = useQalamStore((s) => s.setActiveSection);
  const setActiveChapter = useQalamStore((s) => s.setActiveChapter);

  const [mode, setMode] = useState<'board' | 'timeline'>('board');
  const [editingNode, setEditingNode] = useState<StoryNode | null>(null);
  const [storylineModal, setStorylineModal] = useState(false);
  const [newSlName, setNewSlName] = useState('');
  const [newSlColor, setNewSlColor] = useState('#007AFF');

  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<TimelineEvent | null>(null);
  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState('');
  const [evDesc, setEvDesc] = useState('');
  const [evChapterId, setEvChapterId] = useState('');

  const [measuredMap, setMeasuredMap] = useState<
    Record<string, { width?: number; height?: number }>
  >({});

  const enrichedNodes: Node[] = useMemo(() => {
    return book.storyNodes.map((n) => {
      const storyline = book.storylines.find((sl) => sl.id === n.data.storylineId);
      const chapter = book.chapters.find((ch) => ch.id === n.data.chapterId);
      const measured = measuredMap[n.id];
      return {
        ...n,
        ...(measured ? { measured } : {}),
        zIndex: n.type === 'storyGroup' ? 0 : 2,
        data: {
          ...n.data,
          storylineColor: storyline?.color,
          chapterTitle: chapter?.title,
        },
      };
    });
  }, [book.storyNodes, book.storylines, book.chapters, measuredMap]);

  const flowEdges: Edge[] = useMemo(() => {
    return book.storyEdges.map((e) => ({
      ...e,
      type: 'smoothstep',
      style: { stroke: 'var(--q-text-secondary)', strokeWidth: 1.5 },
      labelStyle: { fontSize: 11, fill: 'var(--q-text-secondary)' },
    }));
  }, [book.storyEdges]);

  const onNodesChange = useCallback(
    (changes: NodeChangeset<Node>) => {
      const updated = changes.applyTo(enrichedNodes);
      const nextMeasured: Record<string, { width?: number; height?: number }> = {};
      let hasMeasuredChange = false;
      for (const n of updated) {
        if (n.measured) {
          nextMeasured[n.id] = n.measured;
          const prev = measuredMap[n.id];
          if (!prev || prev.width !== n.measured.width || prev.height !== n.measured.height) {
            hasMeasuredChange = true;
          }
        }
      }
      if (hasMeasuredChange) {
        setMeasuredMap((prev) => ({ ...prev, ...nextMeasured }));
      }
      const typedUpdated = updated as unknown as StoryNode[];
      setStoryNodes(
        book.id,
        typedUpdated.map((n) => ({
          id: n.id,
          type: n.type,
          position: n.position,
          style: n.style,
          data: {
            kind: n.data.kind,
            title: n.data.title,
            body: n.data.body,
            storylineId: n.data.storylineId,
            chapterId: n.data.chapterId,
            dateLabel: n.data.dateLabel,
          },
        }))
      );
    },
    [book.id, enrichedNodes, measuredMap, setStoryNodes]
  );

  const onEdgesChange = useCallback(
    (changes: EdgeChangeset<Edge>) => {
      const updated = changes.applyTo(flowEdges) as unknown as StoryEdge[];
      setStoryEdges(
        book.id,
        updated.map((e) => ({ id: e.id, source: e.source, target: e.target, label: e.label }))
      );
    },
    [book.id, flowEdges, setStoryEdges]
  );

  const onConnect = useCallback(
    (conn: Connection) => {
      const updated = addEdge({ ...conn, id: `e-${Date.now()}` }, flowEdges) as unknown as StoryEdge[];
      setStoryEdges(
        book.id,
        updated.map((e) => ({ id: e.id, source: e.source, target: e.target, label: e.label }))
      );
    },
    [book.id, flowEdges, setStoryEdges]
  );

  const addCanvasNode = (type: StoryNode['type']) => {
    const id = `node-${Date.now()}`;
    const offset = (book.storyNodes.length % 5) * 32;
    const newNode: StoryNode =
      type === 'storyGroup'
        ? {
            id,
            type: 'storyGroup',
            position: { x: 80 + offset, y: 80 + offset },
            style: { width: 420, height: 240 },
            data: { kind: 'group', title: 'Новая группа', body: 'Описание линии или акта' },
          }
        : type === 'storyNote'
          ? {
              id,
              type: 'storyNote',
              position: { x: 140 + offset, y: 140 + offset },
              data: { kind: 'note', title: 'Заметка к сюжету', body: 'Идея или вопрос к сцене' },
            }
          : {
              id,
              type: 'storyCard',
              position: { x: 120 + offset, y: 120 + offset },
              data: {
                kind: 'scene',
                title: 'Новая сцена',
                body: 'Что меняется в этой сцене…',
                storylineId: book.storylines[0]?.id,
              },
            };
    setStoryNodes(book.id, [...book.storyNodes, newNode]);
    setEditingNode(newNode);
  };

  const openNewTimelineEvent = () => {
    setEditingEvent(null);
    setEvTitle('');
    setEvDate('');
    setEvDesc('');
    setEvChapterId('');
    setEventModalOpen(true);
  };

  const openEditTimelineEvent = (ev: TimelineEvent) => {
    setEditingEvent(ev);
    setEvTitle(ev.title);
    setEvDate(ev.dateLabel);
    setEvDesc(ev.description);
    setEvChapterId(ev.chapterId || '');
    setEventModalOpen(true);
  };

  return (
    <div className="relative flex-1 flex flex-col h-full bg-[var(--q-bg)] overflow-hidden">
      {/* Top Floating / Clean Header */}
      <div className="px-4 sm:px-6 py-3 border-b border-[var(--q-divider)] bg-[var(--q-surface)]/80 backdrop-blur-md flex flex-wrap items-center justify-between gap-3 z-20 shrink-0">
        <div className="flex items-center gap-3">
          <QSegmentedControl
            layoutId="story-mode"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'board', label: 'Доска' },
              { value: 'timeline', label: 'Хронология' },
            ]}
          />
          {book.storylines.length > 0 && mode === 'board' && (
            <div className="hidden md:flex items-center gap-3 text-[12.5px] text-[var(--q-text-secondary)]">
              {book.storylines.map((sl) => (
                <span key={sl.id} className="inline-flex items-center gap-1.5">
                  <span style={{ backgroundColor: sl.color }} className="w-2 h-2 rounded-full" />
                  <span>{sl.name}</span>
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {mode === 'board' ? (
            <>
              <QButton size="sm" onClick={() => setStorylineModal(true)}>
                <GitBranch className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Линия</span>
              </QButton>
              <QButton size="sm" onClick={() => addCanvasNode('storyGroup')}>
                <Layers className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Группа</span>
              </QButton>
              <QButton size="sm" onClick={() => addCanvasNode('storyNote')}>
                <StickyNote className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Заметка</span>
              </QButton>
              <QButton variant="primary" size="sm" onClick={() => addCanvasNode('storyCard')}>
                <Plus className="w-3.5 h-3.5" />
                Сцена
              </QButton>
            </>
          ) : (
            <QButton variant="primary" size="sm" onClick={openNewTimelineEvent}>
              <Plus className="w-3.5 h-3.5" />
              Событие
            </QButton>
          )}
        </div>
      </div>

      {mode === 'board' ? (
        <div className="flex-1 relative" data-testid="story-freeform-canvas">
          <ReactFlow
            nodes={enrichedNodes}
            edges={flowEdges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeDoubleClick={(_, node) => {
              const found = book.storyNodes.find((n) => n.id === node.id);
              if (found) setEditingNode(found);
            }}
            fitView
            minZoom={0.35}
            maxZoom={1.6}
          >
            <Background gap={24} size={1} color="var(--q-divider)" />
            <Controls showInteractive={false} />
          </ReactFlow>

          {/* Compact floating hint for Freeform interaction */}
          <div className="pointer-events-none fixed md:absolute bottom-20 md:bottom-4 right-4 px-3 py-1.5 rounded-[10px] q-glass text-[12px] text-[var(--q-text-secondary)]">
            Двойной клик по карточке — редактировать · тяните за точки для связи
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto px-5 sm:px-10 py-8 pb-28">
          <div className="max-w-3xl mx-auto">
            {book.timelineEvents.length === 0 ? (
              <QEmptyState
                icon={<Calendar className="w-6 h-6" />}
                title="Хронология пуста"
                description="Добавляйте ключевые события с датами и привязкой к главам, чтобы видеть последовательность истории."
                action={
                  <QButton variant="primary" onClick={openNewTimelineEvent}>
                    <Plus className="w-4 h-4" />
                    Добавить событие
                  </QButton>
                }
              />
            ) : (
              <div className="relative pl-6 sm:pl-8 space-y-6">
                <div
                  aria-hidden="true"
                  className="absolute left-2 sm:left-2.5 top-3 bottom-3 w-px bg-[var(--q-divider)]"
                />
                {book.timelineEvents.map((ev) => {
                  const linkedChapter = book.chapters.find((c) => c.id === ev.chapterId);
                  return (
                    <div key={ev.id} className="relative">
                      <span
                        aria-hidden="true"
                        className="absolute -left-[21px] sm:-left-[27px] top-5 w-2.5 h-2.5 rounded-full bg-[var(--q-accent)] ring-4 ring-[var(--q-bg)]"
                      />
                      <div className="bg-[var(--q-surface)] rounded-[16px] border border-[var(--q-divider)] p-5 shadow-[var(--q-shadow-sm)]">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[12.5px] font-medium text-[var(--q-accent)]">
                              {ev.dateLabel || 'Без даты'}
                            </p>
                            <h3 className="mt-1 text-[17px] font-semibold text-[var(--q-text)]">
                              {ev.title}
                            </h3>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <QButton size="sm" variant="ghost" onClick={() => openEditTimelineEvent(ev)}>
                              Изменить
                            </QButton>
                            <button
                              type="button"
                              aria-label={`Удалить событие «${ev.title}»`}
                              onClick={() => deleteTimelineEvent(book.id, ev.id)}
                              className="w-8 h-8 rounded-[8px] flex items-center justify-center text-[var(--q-text-secondary)] hover:text-[var(--q-danger)]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        {ev.description && (
                          <p className="mt-2 text-[14.5px] leading-relaxed text-[var(--q-text)]/85">
                            {ev.description}
                          </p>
                        )}
                        {linkedChapter && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveChapter(linkedChapter.id);
                              setActiveSection('manuscript');
                            }}
                            className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--q-accent)] hover:underline"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>Открыть: {linkedChapter.title}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Edit Node Modal */}
      <QModal
        open={Boolean(editingNode)}
        onClose={() => setEditingNode(null)}
        title="Карточка сюжета"
      >
        {editingNode && (
          <div className="space-y-4">
            <div>
              <label className="block text-[13px] font-medium text-[var(--q-text-secondary)] mb-1">
                Заголовок
              </label>
              <input
                type="text"
                value={editingNode.data.title}
                onChange={(e) =>
                  setEditingNode({
                    ...editingNode,
                    data: { ...editingNode.data, title: e.target.value },
                  })
                }
                className="w-full h-10 px-3 rounded-[10px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[14.5px] text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)]"
              />
            </div>

            <div>
              <label className="block text-[13px] font-medium text-[var(--q-text-secondary)] mb-1">
                Описание
              </label>
              <textarea
                rows={4}
                value={editingNode.data.body}
                onChange={(e) =>
                  setEditingNode({
                    ...editingNode,
                    data: { ...editingNode.data, body: e.target.value },
                  })
                }
                className="w-full p-3 rounded-[10px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[14.5px] text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)]"
              />
            </div>

            {editingNode.type === 'storyCard' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[13px] font-medium text-[var(--q-text-secondary)] mb-1">
                      Метка времени
                    </label>
                    <input
                      type="text"
                      value={editingNode.data.dateLabel || ''}
                      onChange={(e) =>
                        setEditingNode({
                          ...editingNode,
                          data: { ...editingNode.data, dateLabel: e.target.value },
                        })
                      }
                      placeholder="День 2 · Утро"
                      className="w-full h-10 px-3 rounded-[10px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[14px] text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-[var(--q-text-secondary)] mb-1">
                      Сюжетная линия
                    </label>
                    <select
                      value={editingNode.data.storylineId || ''}
                      onChange={(e) =>
                        setEditingNode({
                          ...editingNode,
                          data: { ...editingNode.data, storylineId: e.target.value || undefined },
                        })
                      }
                      className="w-full h-10 px-3 rounded-[10px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[14px] text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)]"
                    >
                      <option value="">Без линии</option>
                      {book.storylines.map((sl) => (
                        <option key={sl.id} value={sl.id}>
                          {sl.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-[var(--q-text-secondary)] mb-1">
                    Привязать к главе
                  </label>
                  <select
                    value={editingNode.data.chapterId || ''}
                    onChange={(e) =>
                      setEditingNode({
                        ...editingNode,
                        data: { ...editingNode.data, chapterId: e.target.value || undefined },
                      })
                    }
                    className="w-full h-10 px-3 rounded-[10px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[14px] text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)]"
                  >
                    <option value="">Не привязано</option>
                    {book.chapters.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        {ch.title}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            <div className="flex items-center justify-between pt-2">
              <div className="flex items-center gap-2">
                <QButton
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    setStoryNodes(
                      book.id,
                      book.storyNodes.filter((n) => n.id !== editingNode.id)
                    );
                    setStoryEdges(
                      book.id,
                      book.storyEdges.filter(
                        (e) => e.source !== editingNode.id && e.target !== editingNode.id
                      )
                    );
                    setEditingNode(null);
                  }}
                >
                  Удалить
                </QButton>
                {editingNode.data.chapterId && (
                  <QButton
                    size="sm"
                    onClick={() => {
                      setActiveChapter(editingNode.data.chapterId!);
                      setActiveSection('manuscript');
                      setEditingNode(null);
                    }}
                  >
                    Перейти к главе
                  </QButton>
                )}
              </div>

              <QButton
                variant="primary"
                onClick={() => {
                  setStoryNodes(
                    book.id,
                    book.storyNodes.map((n) => (n.id === editingNode.id ? editingNode : n))
                  );
                  setEditingNode(null);
                }}
              >
                Сохранить
              </QButton>
            </div>
          </div>
        )}
      </QModal>

      {/* Add Storyline Modal */}
      <QModal open={storylineModal} onClose={() => setStorylineModal(false)} title="Новая сюжетная линия" maxWidthClass="max-w-sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (newSlName.trim()) {
              addStoryline(book.id, newSlName, newSlColor);
              setNewSlName('');
              setStorylineModal(false);
            }
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-[13px] font-medium text-[var(--q-text-secondary)] mb-1">
              Название линии
            </label>
            <input
              type="text"
              required
              autoFocus
              value={newSlName}
              onChange={(e) => setNewSlName(e.target.value)}
              placeholder="Например: Линия прошлого"
              className="w-full h-10 px-3 rounded-[10px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[14.5px] text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)]"
            />
          </div>
          <div>
            <label className="block text-[13px] font-medium text-[var(--q-text-secondary)] mb-1.5">
              Цвет маркера
            </label>
            <div className="flex gap-2">
              {['#007AFF', '#34C759', '#FF9500', '#AF52DE', '#8E8E93'].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNewSlColor(c)}
                  style={{ backgroundColor: c }}
                  className={`w-8 h-8 rounded-full ${newSlColor === c ? 'ring-2 ring-offset-2 ring-[var(--q-accent)]' : ''}`}
                />
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <QButton type="button" variant="ghost" onClick={() => setStorylineModal(false)}>
              Отмена
            </QButton>
            <QButton type="submit" variant="primary" disabled={!newSlName.trim()}>
              Создать
            </QButton>
          </div>
        </form>
      </QModal>

      {/* Timeline Event Modal */}
      <QModal
        open={eventModalOpen}
        onClose={() => setEventModalOpen(false)}
        title={editingEvent ? 'Редактировать событие' : 'Новое событие хронологии'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!evTitle.trim()) return;
            if (editingEvent) {
              updateTimelineEvent(book.id, editingEvent.id, {
                title: evTitle.trim(),
                dateLabel: evDate.trim(),
                description: evDesc.trim(),
                chapterId: evChapterId || undefined,
              });
            } else {
              addTimelineEvent(book.id, {
                title: evTitle.trim(),
                dateLabel: evDate.trim(),
                description: evDesc.trim(),
                chapterId: evChapterId || undefined,
              });
            }
            setEventModalOpen(false);
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-[13px] font-medium text-[var(--q-text-secondary)] mb-1">
              Название события
            </label>
            <input
              type="text"
              required
              autoFocus
              value={evTitle}
              onChange={(e) => setEvTitle(e.target.value)}
              className="w-full h-10 px-3 rounded-[10px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[14.5px] text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)]"
            />
          </div>
          <div>
            <label className="block text-[13px] font-medium text-[var(--q-text-secondary)] mb-1">
              Дата или время
            </label>
            <input
              type="text"
              value={evDate}
              onChange={(e) => setEvDate(e.target.value)}
              placeholder="Например: 15 января · Вечер"
              className="w-full h-10 px-3 rounded-[10px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[14.5px] text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)]"
            />
          </div>
          <div>
            <label className="block text-[13px] font-medium text-[var(--q-text-secondary)] mb-1">
              Описание
            </label>
            <textarea
              rows={3}
              value={evDesc}
              onChange={(e) => setEvDesc(e.target.value)}
              className="w-full p-3 rounded-[10px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[14.5px] text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)]"
            />
          </div>
          <div>
            <label className="block text-[13px] font-medium text-[var(--q-text-secondary)] mb-1">
              Глава
            </label>
            <select
              value={evChapterId}
              onChange={(e) => setEvChapterId(e.target.value)}
              className="w-full h-10 px-3 rounded-[10px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[14px] text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)]"
            >
              <option value="">Без привязки</option>
              {book.chapters.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.title}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <QButton type="button" variant="ghost" onClick={() => setEventModalOpen(false)}>
              Отмена
            </QButton>
            <QButton type="submit" variant="primary" disabled={!evTitle.trim()}>
              Сохранить
            </QButton>
          </div>
        </form>
      </QModal>
    </div>
  );
};
