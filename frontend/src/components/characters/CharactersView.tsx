import React, { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, Camera, Check, Edit3, Plus, Trash2, User, Users } from 'lucide-react';
import { useQalamStore } from '../../store/useQalamStore';
import type { Book, Character, CharacterSections } from '../../types/qalam';
import { QButton, QDisclosure, QEmptyState, QModal } from '../ui/Primitives';

interface CharactersViewProps {
  book: Book;
  isMobile: boolean;
}

const SECTION_LABELS: Array<{ key: keyof CharacterSections; title: string; placeholder: string }> = [
  { key: 'biography', title: 'Биография', placeholder: 'Ключевые события жизни до начала книги…' },
  { key: 'appearance', title: 'Внешность', placeholder: 'Возраст, жесты, манера одеваться, запоминающиеся детали…' },
  { key: 'personality', title: 'Характер', placeholder: 'Привычки, сильные стороны, уязвимости, речь…' },
  { key: 'motivation', title: 'Мотивация', placeholder: 'Чего персонаж хочет на самом деле и чего боится…' },
  { key: 'relationshipsText', title: 'Отношения', placeholder: 'Связи с другими героями, доверие, конфликты…' },
  { key: 'arc', title: 'Развитие персонажа', placeholder: 'Как герой меняется от начала к финалу истории…' },
  { key: 'appearances', title: 'Появления в главах', placeholder: 'Главы и ключевые сцены с участием персонажа…' },
  { key: 'notes', title: 'Заметки', placeholder: 'Свободные мысли, реплики, детали…' },
];

export const CharactersView: React.FC<CharactersViewProps> = ({ book, isMobile }) => {
  const createCharacter = useQalamStore((s) => s.createCharacter);
  const updateCharacter = useQalamStore((s) => s.updateCharacter);
  const deleteCharacter = useQalamStore((s) => s.deleteCharacter);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingHeader, setEditingHeader] = useState(false);
  const [editingSection, setEditingSection] = useState<keyof CharacterSections | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Character | null>(null);
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const activeChar = book.characters.find((c) => c.id === selectedId) ?? null;

  const handlePhotoUpload = (file: File, onDataUrl: (url: string) => void) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  if (activeChar) {
    return (
      <div className="flex-1 overflow-y-auto bg-[var(--q-bg)] px-5 sm:px-10 py-8 pb-28">
        <div className="max-w-3xl mx-auto">
          <div className="flex items-center justify-between gap-4 mb-6">
            <button
              type="button"
              onClick={() => {
                setSelectedId(null);
                setEditingHeader(false);
                setEditingSection(null);
              }}
              className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[var(--q-accent)] hover:opacity-80 min-h-[40px]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Все персонажи</span>
            </button>

            <div className="flex items-center gap-2">
              <QButton
                size="sm"
                variant={editingHeader ? 'primary' : 'secondary'}
                onClick={() => setEditingHeader((v) => !v)}
              >
                {editingHeader ? (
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
                aria-label={`Удалить персонажа «${activeChar.name}»`}
                onClick={() => setDeleteTarget(activeChar)}
                className="min-w-[36px] min-h-[36px] rounded-[10px] flex items-center justify-center text-[var(--q-text-secondary)] hover:text-[var(--q-danger)] hover:bg-[var(--q-danger)]/10 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Profile Top Card */}
          <div className="bg-[var(--q-surface)] rounded-[20px] border border-[var(--q-divider)] p-6 sm:p-8 shadow-[var(--q-shadow-sm)]">
            <div className={`flex ${isMobile ? 'flex-col items-start' : 'flex-row items-center'} gap-6 sm:gap-8`}>
              <div className="relative w-32 sm:w-40 aspect-[3/4] rounded-[14px] overflow-hidden bg-[var(--q-surface-secondary)] shrink-0 shadow-[var(--q-shadow-sm)]">
                {activeChar.avatarUrl && !imgErrors[activeChar.id] ? (
                  <img
                    src={activeChar.avatarUrl}
                    alt={activeChar.name}
                    referrerPolicy="no-referrer"
                    onError={() => setImgErrors((m) => ({ ...m, [activeChar.id]: true }))}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[var(--q-text-secondary)]">
                    <User className="w-10 h-10 opacity-50" />
                  </div>
                )}
                <button
                  type="button"
                  aria-label="Загрузить портрет персонажа"
                  onClick={() => avatarInputRef.current?.click()}
                  className="absolute bottom-2 right-2 w-8 h-8 rounded-full q-glass flex items-center justify-center text-[var(--q-text)] shadow-sm hover:scale-105 transition-transform"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      handlePhotoUpload(file, (url) =>
                        updateCharacter(book.id, activeChar.id, {
                          avatarUrl: url,
                          gallery: [...activeChar.gallery, url],
                        })
                      );
                    }
                  }}
                />
              </div>

              <div className="flex-1 min-w-0 w-full">
                {editingHeader ? (
                  <div className="space-y-3">
                    <input
                      type="text"
                      value={activeChar.name}
                      onChange={(e) =>
                        updateCharacter(book.id, activeChar.id, { name: e.target.value })
                      }
                      placeholder="Имя персонажа"
                      className="w-full px-3 py-2 rounded-[10px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[22px] font-semibold text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)]"
                    />
                    <input
                      type="text"
                      value={activeChar.role}
                      onChange={(e) =>
                        updateCharacter(book.id, activeChar.id, { role: e.target.value })
                      }
                      placeholder="Роль в истории"
                      className="w-full px-3 py-2 rounded-[10px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[14px] text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)]"
                    />
                    <textarea
                      rows={3}
                      value={activeChar.shortDescription}
                      onChange={(e) =>
                        updateCharacter(book.id, activeChar.id, { shortDescription: e.target.value })
                      }
                      placeholder="Краткое описание…"
                      className="w-full px-3 py-2 rounded-[10px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[14.5px] leading-relaxed text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)]"
                    />
                  </div>
                ) : (
                  <div>
                    <h2 className="text-[26px] sm:text-[30px] font-semibold tracking-tight text-[var(--q-text)] leading-tight">
                      {activeChar.name}
                    </h2>
                    <p className="mt-1 text-[14px] text-[var(--q-text-secondary)]">
                      {activeChar.role}
                    </p>
                    <p className="mt-4 text-[15.5px] leading-[1.65] text-[var(--q-text)]/90 font-manuscript">
                      {activeChar.shortDescription || 'Нажмите «Изменить», чтобы добавить описание.'}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Collapsible Editorial Sections */}
          <div className="mt-6 bg-[var(--q-surface)] rounded-[20px] border border-[var(--q-divider)] px-6 py-2 shadow-[var(--q-shadow-sm)]">
            {SECTION_LABELS.map((sec, idx) => {
              const value = activeChar.sections[sec.key];
              const isEditing = editingSection === sec.key;

              return (
                <QDisclosure
                  key={sec.key}
                  title={sec.title}
                  subtitle={value ? value.slice(0, 72) : 'Пусто'}
                  defaultOpen={idx < 2 && Boolean(value)}
                  action={
                    <button
                      type="button"
                      onClick={() => setEditingSection(isEditing ? null : sec.key)}
                      className="text-[13px] font-medium text-[var(--q-accent)] hover:opacity-80 px-2 py-1"
                    >
                      {isEditing ? 'Готово' : 'Изменить'}
                    </button>
                  }
                >
                  {isEditing ? (
                    <textarea
                      rows={4}
                      autoFocus
                      value={value}
                      onChange={(e) =>
                        updateCharacter(book.id, activeChar.id, {
                          sections: { ...activeChar.sections, [sec.key]: e.target.value },
                        })
                      }
                      placeholder={sec.placeholder}
                      className="w-full p-3.5 rounded-[12px] bg-[var(--q-bg)] border border-[var(--q-divider)] text-[15px] leading-relaxed text-[var(--q-text)] focus:outline-none focus:border-[var(--q-accent)]"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingSection(sec.key)}
                      className="w-full text-left font-manuscript text-[16px] leading-[1.7] text-[var(--q-text)]/90 whitespace-pre-wrap hover:text-[var(--q-text)]"
                    >
                      {value || (
                        <span className="font-ui text-[14px] text-[var(--q-text-secondary)]">
                          Нажмите, чтобы заполнить раздел «{sec.title}»…
                        </span>
                      )}
                    </button>
                  )}
                </QDisclosure>
              );
            })}
          </div>

          {/* Visual References / Illustrations */}
          <div className="mt-6 bg-[var(--q-surface)] rounded-[20px] border border-[var(--q-divider)] p-6 shadow-[var(--q-shadow-sm)]">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[15px] font-medium text-[var(--q-text)]">Иллюстрации и образы</h3>
              <QButton size="sm" onClick={() => galleryInputRef.current?.click()}>
                <Plus className="w-3.5 h-3.5" />
                Добавить фото
              </QButton>
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    handlePhotoUpload(file, (url) =>
                      updateCharacter(book.id, activeChar.id, {
                        gallery: [...activeChar.gallery, url],
                        avatarUrl: activeChar.avatarUrl || url,
                      })
                    );
                  }
                }}
              />
            </div>

            {activeChar.gallery.length === 0 ? (
              <p className="text-[13.5px] text-[var(--q-text-secondary)]">
                Добавляйте портреты, референсы одежды или детали образа.
              </p>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
                {activeChar.gallery.map((img, i) => (
                  <div
                    key={`${img.slice(0, 24)}-${i}`}
                    className="group relative aspect-[3/4] rounded-[12px] overflow-hidden bg-[var(--q-surface-secondary)]"
                  >
                    <img src={img} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => updateCharacter(book.id, activeChar.id, { avatarUrl: img })}
                      className="absolute bottom-2 inset-x-2 py-1 rounded-[7px] q-glass text-[11px] font-medium text-[var(--q-text)] opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      Сделать основным
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <QModal
          open={Boolean(deleteTarget)}
          onClose={() => setDeleteTarget(null)}
          title="Удалить персонажа?"
          maxWidthClass="max-w-sm"
        >
          <div className="space-y-4">
            <p className="text-[14px] text-[var(--q-text-secondary)]">
              Профиль «{deleteTarget?.name}» будет удалён из книги.
            </p>
            <div className="flex justify-end gap-2">
              <QButton variant="ghost" onClick={() => setDeleteTarget(null)}>
                Отмена
              </QButton>
              <QButton
                variant="danger"
                onClick={() => {
                  if (deleteTarget) {
                    deleteCharacter(book.id, deleteTarget.id);
                    setDeleteTarget(null);
                    setSelectedId(null);
                  }
                }}
              >
                Удалить
              </QButton>
            </div>
          </div>
        </QModal>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--q-bg)] px-5 sm:px-10 py-8 pb-28">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center justify-between gap-4 mb-8">
          <div>
            <h2 className="text-[22px] sm:text-[26px] font-semibold tracking-tight text-[var(--q-text)]">
              Персонажи
            </h2>
            <p className="mt-1 text-[13.5px] text-[var(--q-text-secondary)]">
              Личная коллекция героев книги «{book.title}»
            </p>
          </div>
          <QButton
            variant="primary"
            onClick={() => {
              const created = createCharacter(book.id);
              setSelectedId(created.id);
              setEditingHeader(true);
            }}
          >
            <Plus className="w-4 h-4" />
            Новый персонаж
          </QButton>
        </div>

        {book.characters.length === 0 ? (
          <QEmptyState
            icon={<Users className="w-6 h-6" />}
            title="Пока нет персонажей"
            description="Создайте первого героя, чтобы хранить портрет, характер, мотивацию и связи с другими участниками истории."
            action={
              <QButton
                variant="primary"
                onClick={() => {
                  const created = createCharacter(book.id);
                  setSelectedId(created.id);
                  setEditingHeader(true);
                }}
              >
                <Plus className="w-4 h-4" />
                Добавить персонажа
              </QButton>
            }
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {book.characters.map((char) => (
              <motion.button
                key={char.id}
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={() => setSelectedId(char.id)}
                className="group text-left bg-[var(--q-surface)] rounded-[18px] border border-[var(--q-divider)] overflow-hidden shadow-[var(--q-shadow-sm)] hover:shadow-[var(--q-shadow-md)] transition-all duration-200 flex flex-col"
              >
                <div className="aspect-[4/4.3] w-full overflow-hidden bg-[var(--q-surface-secondary)]">
                  {char.avatarUrl && !imgErrors[char.id] ? (
                    <img
                      src={char.avatarUrl}
                      alt={char.name}
                      referrerPolicy="no-referrer"
                      onError={() => setImgErrors((m) => ({ ...m, [char.id]: true }))}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[var(--q-text-secondary)]">
                      <span className="font-manuscript text-[40px] font-medium opacity-45">
                        {char.name.slice(0, 1).toUpperCase()}
                      </span>
                    </div>
                  )}
                </div>
                <div className="p-5 flex-1 flex flex-col">
                  <h3 className="text-[18px] font-semibold tracking-tight text-[var(--q-text)] group-hover:text-[var(--q-accent)] transition-colors">
                    {char.name}
                  </h3>
                  <p className="mt-0.5 text-[13px] text-[var(--q-text-secondary)] truncate">
                    {char.role}
                  </p>
                  <p className="mt-3 text-[14px] leading-relaxed text-[var(--q-text)]/80 line-clamp-3">
                    {char.shortDescription}
                  </p>
                </div>
              </motion.button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
