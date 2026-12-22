export interface ForwardedFromMeta {
  userId: string;
  name: string;
}

export type ParsedChatMessage = (
  | { kind: 'image'; src: string; caption?: string }
  | { kind: 'voice'; src: string }
  | { kind: 'video'; src: string }
  | { kind: 'file'; src: string; fileName: string; sizeLabel?: string }
  | { kind: 'text'; text: string }
) & { forwardedFrom?: ForwardedFromMeta };

export function stripForwardedPrefix(content: string): string {
  return content.replace(/^\[fwd\][\s\S]*?\[\/fwd\]/, '');
}

export function encodeForwardedChatMessage(
  from: ForwardedFromMeta,
  rawContent: string
): string {
  const inner = stripForwardedPrefix(rawContent);
  const safeName = from.name.replace(/[|\[\]\r\n]/g, ' ').trim() || 'Student';
  return `[fwd]${from.userId}|${safeName}[/fwd]${inner}`;
}

export function encodeChatImageMessage(url: string): string {
  return `[img]${url}[/img]`;
}

export function encodeChatVoiceMessage(src: string): string {
  return `[voice]${src}[/voice]`;
}

export function encodeChatVideoMessage(src: string): string {
  return `[video]${src}[/video]`;
}

export function formatBytesLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function encodeChatFileMessage(
  src: string,
  fileName: string,
  sizeBytes = 0
): string {
  const safeName = fileName.replace(/[|\[\]\r\n]/g, '_').trim() || 'document';
  return `[file]${src}|${safeName}|${Math.max(0, Math.round(sizeBytes))}[/file]`;
}

export function parseChatMessage(content: string): ParsedChatMessage {
  let body = content;
  let forwardedFrom: ForwardedFromMeta | undefined;

  const fwdMatch = content.match(/^\[fwd\]([\s\S]+?)\[\/fwd\]([\s\S]*)$/);
  if (fwdMatch) {
    const [rawUserId, ...nameParts] = fwdMatch[1].split('|');
    const userId = (rawUserId ?? '').trim();
    const name = nameParts.join('|').trim() || 'Student';
    if (userId) {
      forwardedFrom = { userId, name };
    }
    body = fwdMatch[2] ?? '';
  }

  const imgMatch = body.match(/^\[img\]([\s\S]+?)\[\/img\](?:\s*([\s\S]*))?$/);
  if (imgMatch) {
    const src = imgMatch[1].trim();
    const caption = imgMatch[2]?.trim() || undefined;
    return { kind: 'image', src, caption, forwardedFrom };
  }

  const voiceMatch = body.match(/^\[voice\]([\s\S]+?)\[\/voice\]$/);
  if (voiceMatch) {
    return { kind: 'voice', src: voiceMatch[1].trim(), forwardedFrom };
  }

  const videoMatch = body.match(/^\[video\]([\s\S]+?)\[\/video\]$/);
  if (videoMatch) {
    return { kind: 'video', src: videoMatch[1].trim(), forwardedFrom };
  }

  const fileMatch = body.match(/^\[file\]([\s\S]+?)\[\/file\]$/);
  if (fileMatch) {
    const parts = fileMatch[1].split('|');
    const src = (parts[0] ?? '').trim();
    const fileName = (parts[1] ?? 'Document').trim() || 'Document';
    const bytes = Number(parts[2] ?? 0);
    const sizeLabel = bytes > 0 ? formatBytesLabel(bytes) : undefined;
    return { kind: 'file', src, fileName, sizeLabel, forwardedFrom };
  }

  return { kind: 'text', text: body, forwardedFrom };
}

type TranslateFn = (key: string, opts?: Record<string, string>) => string;

const INQUIRY_PATTERNS = [
  /^Hi! I am interested in your "(.+?)" \(([\d,]+) ETB\)(?: and would like to buy it(?:\s+if it is still avail[a-z.]*)?\.?|\. Is it still available\?)(?:\s*Preferred meetup date:.*)?(?:\s*Note:.*)?$/i,
  /^ሰላም!\s*(?:ለሽያጭ ያቀረቡትን\s*)?"(.+?)"\s*\(([\d,]+)\s*ብር\)\s*ገና ካልተሸጠ መግዛት እፈልጋለሁ(?:።|\.)?$/,
  /^Akkam!\s*(?:Meeshaa kee\s*)?"(.+?)"\s*\(([\d,]+)\s*ETB\)\s*yoo ammayyuu jiraate bitachuu nan barbaada\.?$/i,
];

export function parsePurchaseInquiry(text: string): { title: string; price: string } | null {
  const trimmed = text.trim();
  for (const rx of INQUIRY_PATTERNS) {
    const m = trimmed.match(rx);
    if (m) return { title: m[1], price: m[2] };
  }
  return null;
}

export function localizePurchaseInquiryText(
  text: string,
  t?: TranslateFn,
  translatedTitle?: string
): string {
  if (!t) return text;
  const parsed = parsePurchaseInquiry(text);
  if (parsed) {
    return t('market.purchaseInquiryMsg', {
      title: translatedTitle || parsed.title,
      price: parsed.price,
    });
  }
  return text;
}

export function formatChatPreview(content: string | null | undefined, t?: TranslateFn): string {
  if (!content) return '';
  if (content.startsWith('[fwd]') && !content.includes('[/fwd]')) {
    return '↪️ Forwarded message';
  }
  const parsed = parseChatMessage(content);
  const base =
    parsed.kind === 'image'
      ? '📷 Photo'
      : parsed.kind === 'voice'
        ? '🎤 Voice message'
        : parsed.kind === 'video'
          ? '🎥 Video message'
          : parsed.kind === 'file'
            ? '📄 Document'
            : localizePurchaseInquiryText(parsed.text, t);
  return parsed.forwardedFrom ? `↪️ ${base}` : base;
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not encode file.'));
    };
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(blob);
  });
}
