'use client';

import { useEffect, useRef, useState } from 'react';

import { Button, Spinner } from '@/components/ui/button';
import { Icon } from '@/components/ui/icons';
import { Modal } from '@/components/ui/modal';
import { toast } from '@/components/ui/toast';
import { uploadMedia } from '@/services/api/admin-api';
import { ApiError, describeApiError } from '@/services/api/api-error';
import { resolveMediaUrl } from '@/services/api/config';
import { cn } from '@/utils/cn';
import { randomId } from '@/utils/random-id';

export const MAX_MEDIA = 10;
export const MAX_VIDEOS = 3;
/** Below this a picture looks soft on a phone held close, and on a desktop zoom. */
export const RECOMMENDED_IMAGE_PX = 1200;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/webm';

const VIDEO_ADDRESS = /\.(mp4|mov|webm)(\?.*)?$/i;

/** Rough guesses for an address typed in by hand. Uploaded files get their real type from the server. */
const guessTypeFromAddress = (url) => (VIDEO_ADDRESS.test(url) ? 'VIDEO' : 'IMAGE');

/** The count and limit rules, shared with the form's own validation. */
export function describeMediaProblem(items) {
  if (items.length > MAX_MEDIA) return `Add at most ${MAX_MEDIA} pictures and videos.`;
  if (items.filter((item) => item.mediaType === 'VIDEO').length > MAX_VIDEOS) {
    return `Add at most ${MAX_VIDEOS} videos.`;
  }
  return null;
}

/** A quick check before sending, so an obviously wrong file fails at once. The server checks again. */
function checkFile(file) {
  const isVideo = file.type.startsWith('video/');
  const isImage = file.type.startsWith('image/');
  if (!isVideo && !isImage) return 'Only pictures and videos can be uploaded.';
  if (isImage && file.size > MAX_IMAGE_BYTES) return 'Pictures can be up to 5 MB.';
  if (isVideo && file.size > MAX_VIDEO_BYTES) return 'Videos can be up to 50 MB.';
  return null;
}

/** True when a picture's sides are equal, give or take 2%. */
export const isSquare = (size) => Boolean(size && Math.abs(size.width - size.height) <= Math.max(size.width, size.height) * 0.02);
export const isSharp = (size) => Boolean(size && size.width >= RECOMMENDED_IMAGE_PX && size.height >= RECOMMENDED_IMAGE_PX);

/** 1234567 -> "1.2 MB", 980000 -> "957 KB". */
export function formatBytes(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

const IMAGE_SLOTS = ['Store cover', 'Angle view', 'In-use / scale', 'Unboxing & pack'];

/** "#1 Store cover", "#2 Angle view" and so on; videos are store reels. The first picture is always the cover. */
export function slotLabel(value, index) {
  const item = value[index];
  if (item.mediaType === 'VIDEO') return 'Store reel';
  const pictureNumber = value.slice(0, index + 1).filter((entry) => entry.mediaType === 'IMAGE').length - 1;
  return IMAGE_SLOTS[pictureNumber] ?? 'Extra angle';
}

/** The last part of an address, without its query: what the admin recognises a file by. */
export const fileName = (url) => decodeURIComponent(url.split('?')[0].split('/').pop() || url);

/**
 * Everything that changes the product's media list: uploads (one after another), web
 * addresses, re-ordering, removal and alt text. One instance serves every place on the form
 * that adds media, so they all share the same uploads in progress.
 *
 * `update` receives a function from the current list to the next one, so an upload that
 * finishes late is added to whatever the list has become by then, never to an old copy.
 */
export function useMediaLibrary({ value, update, onUploadingChange }) {
  const [fileInput, setFileInput] = useState(null);
  const [notes, setNotes] = useState([]);

  const uploadFiles = async (files) => {
    const added = [];
    for (const file of files) {
      const id = randomId();
      const problem = checkFile(file) ?? describeMediaProblem([...value, ...added, { url: '', mediaType: file.type.startsWith('video/') ? 'VIDEO' : 'IMAGE', altText: null }]);
      if (problem) {
        setNotes((current) => [...current, { id, name: file.name, state: 'failed', message: problem }]);
        toast.error(`${file.name} was not uploaded. ${problem}`);
        continue;
      }
      setNotes((current) => [...current, { id, name: file.name, state: 'uploading' }]);
      try {
        // A dropped connection between the panel and the server is not the file's fault: one more try.
        const uploaded = await uploadMedia(file).catch((failure) =>
          failure instanceof ApiError && ['SERVER_ERROR', 'NETWORK_ERROR'].includes(failure.code) ? uploadMedia(file) : Promise.reject(failure)
        );
        const item = { url: uploaded.url, mediaType: uploaded.mediaType, altText: null };
        added.push(item);
        update((current) => [...current, item]);
        setNotes((current) => current.filter((note) => note.id !== id));
        toast.success(`${file.name} uploaded.`);
      } catch (caught) {
        const message = caught instanceof ApiError ? describeApiError(caught) : caught?.message || 'The upload failed.';
        toast.error(`${file.name} was not uploaded. ${message}`);
        setNotes((current) => current.map((note) => (note.id === id ? { ...note, state: 'failed', message } : note)));
      }
    }
  };

  const isUploading = notes.some((note) => note.state === 'uploading');
  useEffect(() => {
    onUploadingChange?.(isUploading);
  }, [isUploading, onUploadingChange]);

  const moveTo = (from, to) =>
    update((current) => {
      if (from === to || to < 0 || to >= current.length) return current;
      const next = [...current];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });

  return {
    value,
    notes,
    isUploading,
    isFull: value.length >= MAX_MEDIA,
    /** A callback ref for the one hidden file box (see MediaFileInput). */
    attachFileInput: setFileInput,
    openPicker: () => {
      if (fileInput && !fileInput.disabled) fileInput.click();
      else toast.error(value.length >= MAX_MEDIA ? `A product can have at most ${MAX_MEDIA} pictures and videos.` : 'The file chooser is not ready. Wait for saving to finish, or reload the page.');
    },
    /** Uploads chosen or dropped files, one after another. */
    addFiles: (files) => {
      const chosen = Array.from(files ?? []);
      if (chosen.length === 0) return;
      // Anything unexpected is said out loud too, never swallowed.
      uploadFiles(chosen).catch((error) => toast.error(`The upload could not start. ${error.message}`));
    },
    dismissNote: (id) => setNotes((current) => current.filter((note) => note.id !== id)),
    /** Adds a typed-in address; returns why it was refused, or null. */
    addAddress: (address) => {
      const url = address.trim();
      const refuse = (reason) => {
        toast.error(reason);
        return reason;
      };
      if (!/^https?:\/\/\S+$/i.test(url)) return refuse('Enter a full web address starting with http:// or https://.');
      const next = [...value, { url, mediaType: guessTypeFromAddress(url), altText: null }];
      const problem = describeMediaProblem(next);
      if (problem) return refuse(problem);
      update(() => next);
      toast.success('Added from the web address.');
      return null;
    },
    moveTo,
    remove: (index) => update((current) => current.filter((_, position) => position !== index)),
    setAltText: (index, altText) =>
      update((current) => current.map((item, position) => (position === index ? { ...item, altText: altText === '' ? null : altText } : item))),
    /** Sharpest pictures first, videos after them; unmeasured pictures keep their place among the rest. */
    sortByResolution: (facts) => {
      const pixels = (item) => (facts[item.url]?.width ?? 0) * (facts[item.url]?.height ?? 0);
      const pictures = value.filter((item) => item.mediaType === 'IMAGE').sort((a, b) => pixels(b) - pixels(a));
      update(() => [...pictures, ...value.filter((item) => item.mediaType === 'VIDEO')]);
    },
    /** Fills only the empty alt texts, from the product name and each slot. */
    fillAltText: (productName) => {
      const name = productName.trim();
      if (!name) return;
      update(() => value.map((item, index) => (item.altText ? item : { ...item, altText: `${name} – ${slotLabel(value, index).toLowerCase()}`.slice(0, 200) })));
    },
  };
}

/**
 * The pixel size of every picture and, where the server says, the file size and format.
 * Measured in the background once per address; anything that cannot be read stays unknown.
 */
export function useMediaFacts(value) {
  const [facts, setFacts] = useState({});
  const started = useRef(new Set());

  useEffect(() => {
    for (const item of value) {
      if (started.current.has(item.url)) continue;
      started.current.add(item.url);
      const src = resolveMediaUrl(item.url);
      const record = (patch) => setFacts((current) => ({ ...current, [item.url]: { ...current[item.url], ...patch } }));
      if (item.mediaType === 'IMAGE') {
        const image = new window.Image();
        image.onload = () => record({ width: image.naturalWidth, height: image.naturalHeight });
        image.onerror = () => toast.error(`${fileName(item.url)} could not be opened. Check that the address leads straight to a picture, or remove it and upload the file.`);
        image.src = src;
      }
      // Only our own files are asked. Another site refuses the question, which browser extensions
      // then report as an error on the page.
      if (!src.startsWith('/')) continue;
      fetch(src, { method: 'HEAD' })
        .then((response) => {
          if (!response.ok) return;
          const bytes = Number(response.headers.get('content-length'));
          const format = response.headers.get('content-type')?.split('/')[1]?.split(';')[0];
          record({ ...(bytes > 0 ? { bytes } : {}), ...(format ? { format: format.replace('quicktime', 'mov').toUpperCase() } : {}) });
        })
        .catch(() => {});
    }
  }, [value]);

  return facts;
}

/** The one hidden file box behind every "upload" control on the form. */
export function MediaFileInput({ library, disabled }) {
  // Taken apart first: the callback ref must not make the rest of the library look like a ref.
  const { attachFileInput, isFull, addFiles } = library;
  return (
    <input
      ref={attachFileInput}
      type="file"
      multiple
      accept={ACCEPT}
      className="sr-only"
      tabIndex={-1}
      aria-hidden="true"
      disabled={disabled || isFull}
      onChange={(event) => {
        const files = Array.from(event.target.files ?? []);
        // Cleared so choosing the same file again still counts as a change.
        event.target.value = '';
        addFiles(files);
      }}
    />
  );
}

/** Uploads in progress and the ones that failed. */
export function MediaUploadNotes({ library }) {
  if (library.notes.length === 0) return null;
  return (
    <ul className="space-y-1 text-sm" aria-live="polite">
      {library.notes.map((note) => (
        <li key={note.id} className={cn('flex items-center gap-2', note.state === 'failed' && 'text-danger')}>
          {note.state === 'uploading' ? <Spinner /> : null}
          <span className="truncate">{note.state === 'uploading' ? `Uploading ${note.name}…` : `${note.name}: ${note.message}`}</span>
          {note.state === 'failed' ? (
            <button type="button" className="ml-auto shrink-0 text-xs text-muted underline" onClick={() => library.dismissNote(note.id)}>Dismiss</button>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

/** A box files can be dropped on. `compact` is the smaller one on the first step. */
export function MediaDropzone({ library, disabled, compact = false }) {
  const [isDragging, setIsDragging] = useState(false);
  const blocked = disabled || library.isFull;
  return (
    <div
      onDragOver={(event) => {
        // A card being re-ordered is not a file.
        if (!event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        setIsDragging(false);
        if (!blocked) library.addFiles(event.dataTransfer.files);
      }}
      className={cn(
        'flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed text-center transition-colors',
        compact ? 'flex-row flex-wrap justify-center gap-x-3 gap-y-1 px-4 py-3' : 'px-4 py-9',
        isDragging ? 'border-primary bg-primary-soft/60' : 'border-primary/30 bg-primary-soft/10'
      )}>
      <span className={cn('flex items-center justify-center rounded-full bg-primary-soft text-primary', compact ? 'h-9 w-9' : 'h-11 w-11')}><Icon name={compact ? 'plus' : 'upload'} /></span>
      {compact ? (
        <>
          <Button variant="primary" size="sm" onClick={library.openPicker} disabled={blocked} loading={library.isUploading}>
            {library.isUploading ? 'Uploading…' : 'Add more'}
          </Button>
          <p className="text-xs text-muted">or drop files here</p>
        </>
      ) : (
        <>
          <p className="text-sm font-semibold text-fg">
            Drop photos and videos here, or{' '}
            <button type="button" onClick={library.openPicker} disabled={blocked} className="text-primary underline disabled:opacity-50">choose files</button>
          </p>
          <p className="text-xs text-muted">Photos: JPG, PNG or WebP up to 5 MB. Videos: MP4, MOV or WebM up to 50 MB (at most {MAX_VIDEOS}).</p>
          <ul className="mt-1 flex flex-wrap justify-center gap-2 text-[10px] font-semibold uppercase tracking-wide text-muted">
            <li className="rounded-md border border-line bg-surface px-2 py-1">Square works best</li>
            <li className="rounded-md border border-line bg-surface px-2 py-1">Min {RECOMMENDED_IMAGE_PX} × {RECOMMENDED_IMAGE_PX} px</li>
            <li className="rounded-md border border-line bg-surface px-2 py-1">Plain background</li>
          </ul>
        </>
      )}
    </div>
  );
}

/** A web address box with its button, for pictures hosted elsewhere. */
export function MediaAddressField({ library, disabled, label = 'Or import from public image URL', buttonLabel = 'Fetch' }) {
  const [address, setAddress] = useState('');
  const [error, setError] = useState(null);
  const add = () => {
    const problem = library.addAddress(address);
    setError(problem);
    if (!problem) setAddress('');
  };
  return (
    <div>
      <label className="mb-1.5 block text-sm font-medium text-fg">
        {label}
        <div className="mt-1.5 flex gap-2">
          <input
            type="url"
            inputMode="url"
            placeholder="https://cdn.example.com/assets/product-angle.jpg"
            value={address}
            disabled={disabled}
            onChange={(event) => setAddress(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                add();
              }
            }}
            className="min-h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm font-normal"
          />
          <Button onClick={add} disabled={disabled || address.trim() === ''}>{buttonLabel}</Button>
        </div>
      </label>
      {error ? <p role="alert" className="text-xs text-danger">{error}</p> : null}
    </div>
  );
}

/** The first step's row of slots: the cover, then prompts for the angles customers look for. */
export function QuickMediaSlots({ library, facts, disabled }) {
  const { value } = library;
  const prompts = [
    { icon: 'plus', label: 'Add side view' },
    { icon: 'plus', label: 'Add box contents' },
    { icon: 'video', label: 'Add MP4 reel' },
  ];
  const shown = value.slice(0, 4);
  const empty = prompts.slice(Math.max(0, shown.length - 1)).slice(0, 4 - shown.length);
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {shown.map((item, index) => (
        <li key={`${item.url}-${index}`} className={cn('relative aspect-[4/3] overflow-hidden rounded-xl border-2 bg-bg', index === 0 ? 'border-primary' : 'border-line')}>
          {item.mediaType === 'VIDEO' ? (
            <video src={resolveMediaUrl(item.url)} muted preload="metadata" className="h-full w-full object-cover" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={resolveMediaUrl(item.url)} alt={item.altText ?? ''} className="h-full w-full object-cover" />
          )}
          <span className={cn('absolute left-1.5 top-1.5 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase', index === 0 ? 'bg-primary text-on-primary' : 'bg-surface/90 text-muted')}>
            {index === 0 ? 'Cover' : slotLabel(value, index)}
          </span>
          {facts[item.url]?.width ? <span className="absolute bottom-1.5 left-1.5 rounded bg-fg/70 px-1 font-mono text-[10px] text-white">{facts[item.url].width}×{facts[item.url].height}</span> : null}
          <button type="button" aria-label={`Remove item ${index + 1}`} disabled={disabled} onClick={() => library.remove(index)} className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center rounded-lg bg-surface/90 text-danger shadow-sm hover:bg-surface">
            <Icon name="trash" className="h-4 w-4" />
          </button>
        </li>
      ))}
      {shown.length === 0 ? (
        <li>
          <button type="button" onClick={library.openPicker} disabled={disabled} className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-primary bg-warning-soft/70 text-xs font-bold uppercase tracking-wide text-warning">
            <span className="rounded bg-primary px-1.5 py-0.5 text-[10px] text-on-primary">Cover</span>
            Primary image
          </button>
        </li>
      ) : null}
      {empty.map((prompt) => (
        <li key={prompt.label}>
          <button type="button" onClick={library.openPicker} disabled={disabled || library.isFull} className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-line text-xs text-muted transition-colors hover:border-primary/40 hover:bg-bg disabled:opacity-50">
            <Icon name={prompt.icon} className="h-5 w-5" />
            {prompt.label}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Small square icon buttons on a gallery card. */
/** The shots that sell a product, in the order worth taking them. The next one missing is suggested. */
const SUGGESTED_SHOTS = ['Front view', 'Back or side view', 'Close-up of a detail', 'In use, or next to something for scale', 'The box or pack'];

/** A small round icon button that sits on a photo. */
function PhotoButton({ label, onClick, disabled, danger = false, children }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} disabled={disabled} className={cn('flex h-8 w-8 items-center justify-center rounded-full bg-surface/95 text-sm text-fg shadow-sm ring-1 ring-line transition-colors hover:bg-surface disabled:opacity-40', danger ? 'hover:text-danger' : 'hover:text-primary')}>
      {children}
    </button>
  );
}

/**
 * The ordered gallery customers swipe through. The first picture is shown large as the cover.
 * Cards move by dragging their grip or with the arrows, and files can be dropped anywhere on it.
 */
export function MediaGallery({ library, facts, disabled, productName }) {
  const { value } = library;
  const [dragIndex, setDragIndex] = useState(null);
  const [isFileOver, setIsFileOver] = useState(false);
  const [previewIndex, setPreviewIndex] = useState(null);
  const uploading = library.notes.filter((note) => note.state === 'uploading');
  const nextShot = SUGGESTED_SHOTS[value.filter((item) => item.mediaType === 'IMAGE').length];
  const previewItem = previewIndex === null ? null : value[previewIndex];
  const coverIndex = value.findIndex((item) => item.mediaType === 'IMAGE');
  const blocked = disabled || library.isFull;

  return (
    <section
      className="mt-5"
      onDragOver={(event) => {
        // A card being re-ordered is not a file.
        if (!event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        setIsFileOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setIsFileOver(false);
      }}
      onDrop={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        setIsFileOver(false);
        if (!blocked) library.addFiles(event.dataTransfer.files);
      }}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Drag a photo by its grip to reorder, or drop new files anywhere here.</p>
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" disabled={disabled || value.length < 2} onClick={() => library.sortByResolution(facts)}>
            <Icon name="chart" className="h-4 w-4" /> Sharpest first
          </Button>
          <Button size="sm" variant="ghost" disabled={disabled || value.length === 0 || !productName.trim()} onClick={() => library.fillAltText(productName)}>
            <Icon name="check" className="h-4 w-4 text-primary" /> <span className="text-primary">Fill alt text</span>
          </Button>
        </div>
      </header>

      <ul className={cn('mt-3 grid grid-cols-2 gap-3 rounded-2xl p-1 transition-colors sm:grid-cols-3 xl:grid-cols-4', isFileOver && 'bg-primary-soft/50 ring-2 ring-primary/40')}>
        {value.map((item, index) => {
          const fact = facts[item.url] ?? {};
          const isCover = index === coverIndex;
          const sharp = isSharp(fact);
          const isVideo = item.mediaType === 'VIDEO';
          return (
            <li
              key={item.url + '-' + index}
              onDragOver={(event) => {
                if (dragIndex === null) return;
                event.preventDefault();
              }}
              onDrop={(event) => {
                if (dragIndex === null) return;
                event.preventDefault();
                event.stopPropagation();
                library.moveTo(dragIndex, index);
                setDragIndex(null);
              }}
              className={cn('group flex flex-col overflow-hidden rounded-xl border bg-surface', isCover ? 'border-primary ring-1 ring-primary/30' : 'border-line', dragIndex === index && 'opacity-40')}>
              <div className="relative aspect-square overflow-hidden bg-bg">
                {isVideo ? (
                  <video src={resolveMediaUrl(item.url)} controls preload="metadata" muted className="h-full w-full object-contain" />
                ) : (
                  <button type="button" onClick={() => setPreviewIndex(index)} aria-label={'View item ' + (index + 1) + ' larger'} className="absolute inset-0 cursor-zoom-in">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={resolveMediaUrl(item.url)} alt={item.altText ?? ''} loading="lazy" draggable={false} className="h-full w-full object-contain" />
                  </button>
                )}
                <span className={cn('absolute left-2 top-2 inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold shadow-sm', isCover ? 'bg-primary text-on-primary' : isVideo ? 'bg-violet-600 text-white' : 'bg-surface/95 text-fg ring-1 ring-line')}>
                  {isCover ? <Icon name="star" className="h-3 w-3" /> : isVideo ? <Icon name="video" className="h-3 w-3" /> : null}
                  {isCover ? 'Cover' : '#' + (index + 1)}{isVideo ? ' · Video' : ''}
                </span>
                <span
                  draggable={!disabled}
                  onDragStart={(event) => {
                    setDragIndex(index);
                    event.dataTransfer.effectAllowed = 'move';
                    event.dataTransfer.setData('text/plain', String(index));
                  }}
                  onDragEnd={() => setDragIndex(null)}
                  title="Drag to reorder"
                  className="absolute right-2 top-2 flex h-8 w-8 cursor-grab items-center justify-center rounded-full bg-surface/95 text-muted shadow-sm ring-1 ring-line active:cursor-grabbing">
                  <Icon name="grip" className="h-4 w-4" />
                </span>
                {/* Shown on hover and keyboard focus; always shown on a phone, which has no hover. */}
                <div className="absolute inset-x-2 bottom-2 flex items-center gap-1.5 opacity-100 transition-opacity md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
                  <PhotoButton label={'Move item ' + (index + 1) + ' earlier'} disabled={disabled || index === 0} onClick={() => library.moveTo(index, index - 1)}><Icon name="arrowLeft" className="h-4 w-4" /></PhotoButton>
                  <PhotoButton label={'Move item ' + (index + 1) + ' later'} disabled={disabled || index === value.length - 1} onClick={() => library.moveTo(index, index + 1)}><Icon name="arrowRight" className="h-4 w-4" /></PhotoButton>
                  {!isVideo && !isCover ? <PhotoButton label="Make this the cover" disabled={disabled} onClick={() => library.moveTo(index, 0)}><Icon name="star" className="h-4 w-4" /></PhotoButton> : null}
                  <span className="ml-auto" />
                  <PhotoButton label={'Remove item ' + (index + 1)} danger disabled={disabled} onClick={() => library.remove(index)}><Icon name="trash" className="h-4 w-4" /></PhotoButton>
                </div>
              </div>
              <div className="space-y-1 px-2.5 py-2">
                <p className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-muted">
                  <span className="max-w-full truncate font-medium text-fg" title={fileName(item.url)}>{fileName(item.url)}</span>
                  {fact.width ? <span>{fact.width} × {fact.height}</span> : null}
                  {fact.bytes ? <span>· {formatBytes(fact.bytes)}</span> : null}
                  {!isVideo && fact.width ? (sharp ? <span className="font-medium text-success">· Sharp</span> : <span className="font-medium text-warning">· Below {RECOMMENDED_IMAGE_PX} px</span>) : null}
                  {isCover && isSquare(fact) ? <span className="font-medium text-success">· Square</span> : null}
                </p>
                <label className="block">
                  <span className="sr-only">Short description of item {index + 1}</span>
                  <input
                    type="text"
                    value={item.altText ?? ''}
                    maxLength={200}
                    disabled={disabled}
                    onChange={(event) => library.setAltText(index, event.target.value)}
                    placeholder="Describe it, e.g. Blue notebook, front view"
                    className="min-h-8 w-full rounded-md border border-line bg-bg px-2 text-xs text-fg focus:bg-surface"
                  />
                </label>
              </div>
            </li>
          );
        })}
        {uploading.map((note) => (
          <li key={note.id} aria-label={'Uploading ' + note.name} className="flex aspect-square flex-col items-center justify-center gap-2 rounded-xl border border-line bg-bg text-center">
            <Spinner />
            <span className="max-w-full truncate px-3 text-[11px] text-muted">Uploading {note.name}</span>
          </li>
        ))}
        {!library.isFull ? (
          <li>
            <button type="button" onClick={library.openPicker} disabled={disabled} className="flex h-full min-h-48 w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-line text-center text-muted transition-colors hover:border-primary hover:bg-primary-soft/30 hover:text-primary disabled:opacity-50">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-bg"><Icon name="plus" className="h-5 w-5" /></span>
              <span className="text-sm font-semibold text-fg">Add photo</span>
              <span className="px-3 text-[11px]">{nextShot ? 'Next: ' + nextShot : value.length + ' of ' + MAX_MEDIA + ' used'}</span>
            </button>
          </li>
        ) : null}
      </ul>
      <p className="mt-3 text-xs text-muted">
        <strong className="font-semibold text-fg">Short description:</strong> read aloud to customers who use a screen reader, shown if a picture cannot load, and used by Google to understand the picture. One short sentence is enough.
      </p>
      <Modal open={previewItem !== null} onClose={() => setPreviewIndex(null)} title={previewItem ? (previewIndex === coverIndex ? 'Cover photo' : 'Item ' + (previewIndex + 1)) : ''} wide="xl">
        {previewItem ? (
          previewItem.mediaType === 'VIDEO' ? (
            <video src={resolveMediaUrl(previewItem.url)} controls autoPlay muted className="max-h-[70vh] w-full rounded-lg bg-bg" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={resolveMediaUrl(previewItem.url)} alt={previewItem.altText ?? ''} className="mx-auto max-h-[70vh] w-auto max-w-full rounded-lg object-contain" />
          )
        ) : null}
      </Modal>
    </section>
  );
}
