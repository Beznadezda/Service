import { Badge } from '@mantine/core';
import {
  formatMinutes,
  ScheduledShot,
  Shot,
  TransitionDetail,
} from 'entities/shotPlan';
import { Reorder, useDragControls } from 'motion/react';
import { ReactNode, useRef } from 'react';
import classNames from 'shared/library/ClassNames/classNames';
import { AppImage } from 'shared/ui/AppImage';
import s from './shotPlan.module.scss';

interface ShotCardProps {
  shot: Shot;
  prevShot?: Shot;
  scheduled?: ScheduledShot;
  transition?: TransitionDetail;
  conflict?: boolean;
  draggable?: boolean;
  uploading?: boolean;
  onEdit: (shot: Shot) => void;
  onEditTransition?: (shot: Shot) => void;
  onPickPhoto: (shot: Shot, file: File) => void;
}

const norm = (v?: string | null) => (v ?? '').trim().toLowerCase();
const changed = (a?: string | null, b?: string | null) => {
  const na = norm(a);
  const nb = norm(b);
  return na !== '' && nb !== '' && na !== nb;
};

/** Плашка перестановки между предыдущим и этим кадром — кликабельна для правки. */
function TransitionStrip({
  t,
  onClick,
}: {
  t: TransitionDetail;
  onClick: () => void;
}) {
  const show = t.minutes > 0 || t.move || t.light || t.camera || t.art;
  if (!show) return null;
  const depts: string[] = [];
  if (t.light) depts.push('свет');
  if (t.camera) depts.push('камера');
  if (t.art) depts.push('художка');
  const label = t.move ? 'Переезд' : 'Перестановка';
  const detail = t.move ? ['новая локация', ...depts] : depts;
  const notes: Array<{ k: string; v: string }> = [];
  if (t.lightNote) notes.push({ k: 'свет', v: t.lightNote });
  if (t.cameraNote) notes.push({ k: 'камера', v: t.cameraNote });
  if (t.artNote) notes.push({ k: 'художка', v: t.artNote });
  return (
    <button type="button" className={s.transition} onClick={onClick}>
      <span className={s.transitionHead}>
        <span>{t.move ? '🚚' : '🔧'}</span>
        <span className={s.transitionTime}>
          {label} · {t.minutes} мин
        </span>
        {detail.length > 0 && (
          <span className={s.transitionDepts}>{detail.join(' · ')}</span>
        )}
        <span className={s.transitionEdit}>✎</span>
      </span>
      {notes.length > 0 && (
        <span className={s.transitionNotes}>
          {notes.map((n) => (
            <span key={n.k} className={s.transitionNote}>
              <b>{n.k}:</b> {n.v}
            </span>
          ))}
        </span>
      )}
    </button>
  );
}

export const ShotCard = (props: ShotCardProps) => {
  const {
    shot,
    prevShot,
    scheduled,
    transition,
    conflict,
    draggable,
    uploading,
    onEdit,
    onEditTransition,
    onPickPhoto,
  } = props;
  const controls = useDragControls();
  const fileRef = useRef<HTMLInputElement>(null);

  const mode = [shot.intExt, shot.dayNight].filter(Boolean).join(' · ');
  const extraActors = shot.actors.length - 3;
  const hasNotes = Boolean(
    shot.notes || shot.lightNote || shot.cameraNote || shot.artNote,
  );

  const cardRow = (
    <div
      className={classNames(s.card, { [s.cardConflict]: Boolean(conflict) })}
    >
      {draggable && (
        <div
          className={s.handle}
          onPointerDown={(e) => controls.start(e)}
          aria-label="Перетащить"
        >
          ⠿
        </div>
      )}

      <button
        type="button"
        className={s.thumbBox}
        onClick={() => fileRef.current?.click()}
        aria-label="Раскадровка"
      >
        {shot.storyboardUrl ? (
          <AppImage src={shot.storyboardUrl} className={s.thumb} />
        ) : (
          <span className={s.thumbPlaceholder}>🎬</span>
        )}
        {uploading && <span className={s.uploading}>загрузка…</span>}
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onPickPhoto(shot, file);
          e.target.value = '';
        }}
      />

      <div className={s.body} onClick={() => onEdit(shot)}>
        <div className={s.headerRow}>
          <span className={s.scene}>{shot.sceneNo || '—'}</span>
          {scheduled && (
            <span className={s.time}>
              {formatMinutes(scheduled.startMin)}–
              {formatMinutes(scheduled.endMin)}
            </span>
          )}
          <span className={s.dur}>{shot.estimatedDurationMin} мин</span>
          {shot.isPinned && <span className={s.pinIcon}>📌</span>}
          {mode && <span className={s.modeTag}>{mode}</span>}
        </div>

        {shot.description && <div className={s.desc}>{shot.description}</div>}
        {shot.scriptText && <div className={s.script}>{shot.scriptText}</div>}

        {shot.actors.length > 0 && (
          <div className={s.chips}>
            {shot.actors.slice(0, 3).map((a) => (
              <Badge key={a} size="sm" variant="light" color="violet">
                {a}
              </Badge>
            ))}
            {extraActors > 0 && (
              <Badge size="sm" variant="light" color="gray">
                +{extraActors}
              </Badge>
            )}
          </div>
        )}

        <div className={s.badges}>
          {shot.location && (
            <span className={s.locBadge}>📍 {shot.location}</span>
          )}
          {shot.lightSetup && (
            <span
              className={classNames(s.badge, {
                [s.badgeActive]: changed(prevShot?.lightSetup, shot.lightSetup),
              })}
            >
              свет
            </span>
          )}
          {shot.cameraSetup && (
            <span
              className={classNames(s.badge, {
                [s.badgeActive]: changed(
                  prevShot?.cameraSetup,
                  shot.cameraSetup,
                ),
              })}
            >
              камера
            </span>
          )}
          {shot.artSetup && (
            <span
              className={classNames(s.badge, {
                [s.badgeActive]: changed(prevShot?.artSetup, shot.artSetup),
              })}
            >
              художка
            </span>
          )}
          {hasNotes && <span className={s.notesDot}>📝</span>}
        </div>
      </div>
    </div>
  );

  const content: ReactNode = (
    <>
      {transition && (
        <TransitionStrip
          t={transition}
          onClick={() => onEditTransition?.(shot)}
        />
      )}
      {cardRow}
    </>
  );

  if (!draggable) {
    return <li className={s.cardWrap}>{content}</li>;
  }

  return (
    <Reorder.Item
      value={shot}
      dragListener={false}
      dragControls={controls}
      className={s.cardWrap}
    >
      {content}
    </Reorder.Item>
  );
};
