import React, { useMemo, useRef, useState } from 'react';
import { Background, Controls, ReactFlow, type Edge, type Node } from '@xyflow/react';
import { ArrowLeft, Check, Edit3, Globe2, ImagePlus, Link2, Plus, Trash2 } from 'lucide-react';
import { useQalamStore } from '../../store/useQalamStore';
import type { Book, WorldArticle } from '../../types/qalam';
import { stripHtml } from '../../utils/text';
import { QButton, QEmptyState, QModal, QSegmentedControl } from '../ui/Primitives';

interface WorldViewProps {
  book: Book;
  isMobile: boolean;
}

export const WorldView: React.FC<WorldViewProps> = ({ book, isMobile }) => {
  const activeWorldArticleId = useQalamStore((s) => s.activeWorldArticleId);
  const setActiveWorldArticle = useQalamStore((s) => s.setActiveWorldArticle);
  const createWorldArticle = useQalamStore((s) => s.createWorldArticle);
  const updateWorldArticle = useQalamStore((s) => s.updateWorldArticle);
  const deleteWorldArticle = useQalamStore((s) => s.deleteWorldArticle);
  const addWorldCategory = useQalamStore((s) => s.addWorldCategory);
  const addWorldConnection = useQalamStore((s) => s.addWorldConnection);
  const deleteWorldConnection = useQalamStore((s) => s.deleteWorldConnection);
  const setActiveSection = useQalamStore((s) => s.setActiveSection);

  const [mode, setMode] = useState<'articles' | 'graph'>('articles');
  const [selectedCategory, setSelectedCategory] = useState<string>('Все');
  const [isEditing, setIsEditing] = useState(false);
  const [newCategoryModal, setNewCategoryModal] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  // Graph connection modal
  const [connModal, setConnModal] = useState(false);
  const [connFrom, setConnFrom] = useState('');
  const [connTo, setConnTo] = useState('');
  const [connLabel, setConnLabel] = useState('');

  const imageInputRef = useRef<HTMLInputElement>(null);

  const filteredArticles = useMemo(() => {
    if (selectedCategory === 'Все') return book.worldArticles;
    return book.worldArticles.filter((a) => a.category === selectedCategory);
  }, [book.worldArticles, selectedCategory]);

  const activeArticle: WorldArticle | null =
    book.worldArticles.find((a) => a.id === activeWorldArticleId) ?? filteredArticles[0] ?? null;

  // Build React Flow nodes & edges for visual connections mode
  const graphData = useMemo(() => {
    const items = [
      ...book.worldArticles.map((a) => ({ id: a.id, label: a.title, sub: a.category })),
      ...book.characters.map((c) => ({ id: c.id, label: c.name, sub: 'Персонаж' })),
    ];
    const nodes: Node[] = items.map((item, idx) => {
      const angle = (idx / Math.max(items.length, 1)) * Math.PI * 2;
      const radius = 210;
      return {
        id: item.id,
        position: {
          x: 340 + Math.cos(angle) * radius,
          y: 240 + Math.sin(angle) * radius,
        },
        data: { label: `${item.label}\n(${item.sub})` },
        style: {
          background: 'var(--q-surface)',
          color: 'var(--q-text)',
          border: '1px solid var(--q-divider)',
          borderRadius: '12px',
          padding: '10px 14px',
          fontSize: '13px',
          fontWeight: 500,
          whiteSpace: 'pre-line',
          textAlign: 'center',
          boxShadow: 'var(--q-shadow-sm)',
          width: 170,
        },
      };
    });

    const edges: Edge[] = book.worldConnections.map((c) => ({
      id: c.id,
      source: c.fromId,
      target: c.toId,
      label: c.label,
      type: 'smoothstep',
      style: { stroke: 'var(--q-accent)', strokeWidth: 1.5 },
      labelStyle: { fontSize: 11, fill: 'var(--q-text-secondary)' },
    }));

    return { nodes, edges };
  }, [book.worldArticles, book.characters, book.worldConnections]);

  // Render document content with [[wikilink]] clickable spans
  const renderRichDocument = (html: string) => {
    const plain = stripHtml(html);
    if (!plain) {
      return (
        <p className="text-[var(--q-text-secondary)] italic">
          Статья пока пуста. Нажмите «Изменить», чтобы записать материалы о мире.
        </p>
      );
    }

    const paragraphs = html
      .split(/<\/p>/i)
      .map((p) => stripHtml(p))
      .filter(Boolean);

    return (
      <div className="space-y-4 font-manuscript text-[17px] leading-[1.78] text-[var(--q-text)]">
        {paragraphs.map((para, idx) => {
          const tokens = para.split(/(\[\[[^\]]+\]\])/g);
          return (
            <p key={idx}>
              {tokens.map((tok, tIdx) => {
                const match = tok.match(/^\[\[([^\]]+)\]\]$/);
                if (!match) return <React.Fragment key={tIdx}>{tok}</React.Fragment>;
                const targetTitle = match[1];
                const foundArticle = book.worldArticles.find(
                  (a) => a.title.toLowerCase() === targetTitle.toLowerCase()
                );
                const foundChar = book.characters.find((c) =>
                  c.name.toLowerCase().includes(targetTitle.toLowerCase().slice(0, 5))
                );
                return (
                  <button
                    key={tIdx}
                    type="button"
                    onClick={() => {
                      if (foundArticle) {
                        setActiveWorldArticle(foundArticle.id);
                      } else if (foundChar) {
                        setActiveSection('characters');
                      }
                    }}
                    className="text-[var(--q-accent)] underline decoration-[var(--q-accent)]/40 underline-offset-4 hover:decoration-[var(--q-accent)]"
                  >
                    {targetTitle}
                  </button>
                );
              })}
            </p>
          );
        })}
      </div>
    );
  };

  const handleImageUpload = (file: File) => {
    if (!activeArticle) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateWorldArticle(book.id, activeArticle.id, { coverImage: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const showListPane = !isMobile || !mobileShowDetail;
  const showDetailPane = !isMobile || mobileShowDetail;

  return (
    <div className="flex-1 flex flex-col h-full bg-[var(--q-bg)] overflow-hidden">
      {/* Top Toolbar */}
      <div className="px-4 sm:px-6 py-3 border-b border-[var(--q-divider)] bg-[var(--q-surface)]/80 backdrop-blur-md flex items-center justify-between gap-3 shrink-0">
        <QSegmentedControl
          layoutId="world-mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'articles', label: 'Энциклопедия' },
            { value: 'graph', label: 'Связи' },
          ]}
        />

        <div className="flex items-center gap-2">
          {mode === 'articles' ? (
            <>
              <QButton size="sm" onClick={() => setNewCategoryModal(true)}>
                + Категория
              </QButton>
              <QButton
                variant="primary"
                size="sm"
                onClick={() => {
                  const cat =
                    selectedCategory === 'Все'
                      ? book.worldCategories[0] || 'Локации'
                      : selectedCategory;
                  createWorldArticle(book.id, cat, 'Новая статья');
                  setIsEditing(true);
                  setMobileShowDetail(true);
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                Статья
              </QButton>
            </>
          ) : (
            <QButton
              variant="primary"
              size="sm"
              onClick={() => {
                const allIds = [
                  ...book.worldArticles.map((a) => a.id),
                  ...book.characters.map((c) => c.id),
                ];
                setConnFrom(allIds[0] || '');
                setConnTo(allIds[1] || allIds[0] || '');
                setConnLabel('');
                setConnModal(true);
              }}
            >
              <Link2 className="w-3.5 h-3.5" />
              Новая связь
            </QButton>
          )}
        </div>
      </div>

      {mode === 'graph' ? (
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          <div className="flex-1 relative min-h-[380px]">
            <ReactFlow nodes={graphData.nodes} edges={graphData.edges} fitView>
              <Background gap={24} size={1} color="var(--q-divider)" />
              <Controls showInteractive={false} />
            </ReactFlow>
          </div>
          <aside className="w-full md:w-72 border-t md:border-t-0 md:border-l border-[var(--q-divider)] bg-[var(--q-surface)] p-4 overflow-y-auto shrink-0">
            <h3 className="text-[13px] font-semibold text-[var(--q-text)] mb-3">
              Список связей
            </h3>
            {book.worldConnections.length === 0 ? (
              <p className="text-[13px] text-[var(--q-text-secondary)]">
                Связей пока нет. Создайте первую связь между локацией, организацией или персонажем.
              </p>
            ) : (
              <div className="space-y-2">
                {book.worldConnections.map((c) => {
                  const fromName =
                    book.worldArticles.find((a) => a.id === c.fromId)?.title ||
                    book.characters.find((ch) => ch.id === c.fromId)?.name ||
                    'Объект';
                  const toName =
                    book.worldArticles.find((a) => a.id === c.toId)?.title ||
                    book.characters.find((ch) => ch.id === c.toId)?.name ||
                    'Объект';
                  return (
                    <div
                      key={c.id}
                      className="p-2.5 rounded-[10px] bg-[var(--q-bg)] border border-[var(--q-divider)] flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0 text-[12.5px]">
                        <p className="font-medium text-[var(--q-text)] truncate">{fromName}</p>
                        <p className="text-[var(--q-accent)]">{c.label || 'связано с'}</p>
                        <p className="font-medium text-[var(--q-text)] truncate">{toName}</p>
                      </div>
                      <button
                        type="button"
                        aria-label="Удалить связь"
                        onClick={() => deleteWorldConnection(book.id, c.id)}
                        className="text-[var(--q-text-secondary)] hover:text-[var(--q-danger)] p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </aside>
        </div>
      ) : (
        <div className="flex-1 flex overflow-hidden">
          {/* Categories & Articles List */}
          {showListPane && (
            <aside className="w-full md:w-80 border-r border-[var(--q-divider)] bg-[var(--q-surface)] flex flex-col overflow-hidden shrink-0">
              <div className="p-3 border-b border-[var(--q-divider)] flex flex-wrap gap-1">
                {['Все', ...book.worldCategories].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3 py-1.5 rounded-[8px] text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                      selectedCategory === cat
                        ? 'bg-[var(--q-accent-soft)] text-[var(--q-accent)]'
                        : 'text-[var(--q-text-secondary)] hover:bg-[var(--q-surface-secondary)] hover:text-[var(--q-text)]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-[var(--q-divider)] pb-24">
                {filteredArticles.length === 0 ? (
                  <div className="p-6 text-center text-[13.5px] text-[var(--q-text-secondary)]">
                    В этой категории пока нет статей.
                  </div>
                ) : (
                  filteredArticles.map((art) => {
                    const active = activeArticle?.id === art.id;
                    return (
                      <button
                        key={art.id}
                        type="button"
                        onClick={() => {
                          setActiveWorldArticle(art.id);
                          setIsEditing(false);
                          setMobileShowDetail(true);
                        }}
                        className={`w-full px-4 py-3.5 text-left transition-colors ${
                          active
                            ? 'bg-[var(--q-accent-soft)]/60'
                            : 'hover:bg-[var(--q-surface-secondary)]/50'
                        }`}
                      >
                        <p className="text-[11.5px] text-[var(--q-text-secondary)]">{art.category}</p>
                        <p className="mt-0.5 text-[15px] font-medium text-[var(--q-text)] truncate">
                          {art.title}
                        </p>
                        {art.summary && (
                          <p className="mt-1 text-[13px] text-[var(--q-text-secondary)] line-clamp-2">
                            {art.summary}
                          </p>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </aside>
          )}

          {/* Article Document View */}
          {showDetailPane && (
            <main className="flex-1 overflow-y-auto bg-[var(--q-surface)] px-5 sm:px-12 py-8 pb-28">
              {!activeArticle ? (
                <QEmptyState
                  icon={<Globe2 className="w-6 h-6" />}
                  title="Энциклопедия мира"
                  description="Собирайте заметки о локациях, организациях, истории и терминах вашей книги."
                  action={
                    <QButton
                      variant="primary"
                      onClick={() => {
                        createWorldArticle(book.id, book.worldCategories[0] || 'Локации', 'Первая статья');
                        setIsEditing(true);
                      }}
                    >
                      Создать статью
                    </QButton>
                  }
                />
              ) : (
                <div className="max-w-2xl mx-auto">
                  <div className="flex items-center justify-between gap-3 mb-6">
                    <div className="flex items-center gap-2">
                      {isMobile && (
                        <button
                          type="button"
                          onClick={() => setMobileShowDetail(false)}
                          className="inline-flex items-center gap-1 text-[14px] font-medium text-[var(--q-accent)] mr-2"
                        >
                          <ArrowLeft className="w-4 h-4" />
                          Назад
                        </button>
                      )}
                      <span className="text-[13px] text-[var(--q-text-secondary)]">
                        {activeArticle.category}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <QButton size="sm" onClick={() => imageInputRef.current?.click()}>
                        <ImagePlus className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Иллюстрация</span>
                      </QButton>
                      <input
                        ref={imageInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleImageUpload(f);
                        }}
                      />
                      <QButton
                        size="sm"
                        variant={isEditing ? 'primary' : 'secondary'}
                        onClick={() => setIsEditing((v) => !v)}
                      >
                        {isEditing ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Готово
                          </>
                        ) : (
                          <>
                            <Edit3 className="w-3.5 h-3.5" />
                            Изменить
                          </>
                        )}
                      </QButton>
                      <button
                        type="button"
                        aria-label={`Удалить статью «${activeArticle.title}»`}
                        onClick={() => {
                          deleteWorldArticle(book.id, activeArticle.id);
                          setMobileShowDetail(false);
                        }}
                        className="w-9 h-9 rounded-[9px] flex items-center justify-center text-[var(--q-text-secondary)] hover:text-[var(--q-danger)] hover:bg-[var(--q-danger)]/10"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {activeArticle.coverImage && (
                    <div className="mb-7 aspect-[16/9] w-full rounded-[16px] overflow-hidden bg-[var(--q-surface-secondary)] shadow-[var(--q-shadow-sm)]">
                      <img
                        src={activeArticle.coverImage}
                        alt={activeArticle.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}

                  {isEditing ? (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                          <label className="block text-[12px] text-[var(--q-text-secondary)] mb-1">
                            Название
                          </label>
                          <input
                            type="text"
                            value={activeArticle.title}
                            onChange={(e) =>
                              updateWorldArticle(book.id, activeArticle.id, { title: e.target.value })
                            }
                            className="w-full h-10 px-3 rounded-[10px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[16px] font-semibold text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)]"
                          />
                        </div>
                        <div>
                          <label className="block text-[12px] text-[var(--q-text-secondary)] mb-1">
                            Категория
                          </label>
                          <select
                            value={activeArticle.category}
                            onChange={(e) =>
                              updateWorldArticle(book.id, activeArticle.id, { category: e.target.value })
                            }
                            className="w-full h-10 px-3 rounded-[10px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[14px] text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)]"
                          >
                            {book.worldCategories.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-[12px] text-[var(--q-text-secondary)] mb-1">
                          Краткое резюме
                        </label>
                        <input
                          type="text"
                          value={activeArticle.summary}
                          onChange={(e) =>
                            updateWorldArticle(book.id, activeArticle.id, { summary: e.target.value })
                          }
                          placeholder="Одно предложение о значении в мире…"
                          className="w-full h-10 px-3 rounded-[10px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[14.5px] text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)]"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[12px] text-[var(--q-text-secondary)]">
                            Текст статьи (можно ссылаться через [[Название]])
                          </label>
                        </div>
                        <textarea
                          rows={10}
                          value={stripHtml(activeArticle.content)}
                          onChange={(e) => {
                            const html = e.target.value
                              .split('\n\n')
                              .map((p) => `<p>${p.replace(/\n/g, '<br/>')}</p>`)
                              .join('');
                            updateWorldArticle(book.id, activeArticle.id, { content: html });
                          }}
                          className="w-full p-4 rounded-[12px] bg-[var(--q-bg)] border border-[var(--q-divider)] font-manuscript text-[16px] leading-relaxed text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)]"
                        />
                      </div>
                    </div>
                  ) : (
                    <article>
                      <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-tight text-[var(--q-text)] leading-tight font-manuscript">
                        {activeArticle.title}
                      </h1>
                      {activeArticle.summary && (
                        <p className="mt-3 text-[16px] leading-relaxed text-[var(--q-text-secondary)]">
                          {activeArticle.summary}
                        </p>
                      )}
                      <div className="my-6 border-t border-[var(--q-divider)]" />
                      {renderRichDocument(activeArticle.content)}
                    </article>
                  )}
                </div>
              )}
            </main>
          )}
        </div>
      )}

      {/* Add Custom Category Modal */}
      <QModal
        open={newCategoryModal}
        onClose={() => setNewCategoryModal(false)}
        title="Новая категория"
        maxWidthClass="max-w-sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (newCategoryName.trim()) {
              addWorldCategory(book.id, newCategoryName);
              setSelectedCategory(newCategoryName.trim());
              setNewCategoryName('');
              setNewCategoryModal(false);
            }
          }}
          className="space-y-4"
        >
          <input
            type="text"
            required
            autoFocus
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
            placeholder="Например: Флора, Языки, Архитектура"
            className="w-full h-11 px-3.5 rounded-[11px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[15px] text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)]"
          />
          <div className="flex justify-end gap-2">
            <QButton type="button" variant="ghost" onClick={() => setNewCategoryModal(false)}>
              Отмена
            </QButton>
            <QButton type="submit" variant="primary" disabled={!newCategoryName.trim()}>
              Добавить
            </QButton>
          </div>
        </form>
      </QModal>

      {/* Add World Connection Modal */}
      <QModal open={connModal} onClose={() => setConnModal(false)} title="Новая связь" maxWidthClass="max-w-sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (connFrom && connTo) {
              addWorldConnection(book.id, { fromId: connFrom, toId: connTo, label: connLabel.trim() });
              setConnModal(false);
            }
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-[12px] text-[var(--q-text-secondary)] mb-1">От объекта</label>
            <select
              value={connFrom}
              onChange={(e) => setConnFrom(e.target.value)}
              className="w-full h-10 px-3 rounded-[10px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[14px] text-[var(--q-text)]"
            >
              {book.worldArticles.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title} ({a.category})
                </option>
              ))}
              {book.characters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (Персонаж)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[12px] text-[var(--q-text-secondary)] mb-1">Характер связи</label>
            <input
              type="text"
              value={connLabel}
              onChange={(e) => setConnLabel(e.target.value)}
              placeholder="Например: Хранитель, Основан в"
              className="w-full h-10 px-3 rounded-[10px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[14px] text-[var(--q-text)]"
            />
          </div>
          <div>
            <label className="block text-[12px] text-[var(--q-text-secondary)] mb-1">К объекту</label>
            <select
              value={connTo}
              onChange={(e) => setConnTo(e.target.value)}
              className="w-full h-10 px-3 rounded-[10px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[14px] text-[var(--q-text)]"
            >
              {book.worldArticles.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title} ({a.category})
                </option>
              ))}
              {book.characters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} (Персонаж)
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <QButton type="button" variant="ghost" onClick={() => setConnModal(false)}>
              Отмена
            </QButton>
            <QButton type="submit" variant="primary">
              Связать
            </QButton>
          </div>
        </form>
      </QModal>
    </div>
  );
};
