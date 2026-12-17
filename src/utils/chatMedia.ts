export type ParsedChatMessage =
  | { kind: 'image'; src: string; caption?: string }
  | { kind: 'voice'; src: string }
  | { kind: 'video'; src: string }
  | { kind: 'text'; text: string };

export function encodeChatImageMessage(url: string): string {
  return `[img]${url}[/img]`;
}

export function encodeChatVoiceMessage(src: string): string {
  return `[voice]${src}[/voice]`;
}

export function encodeChatVideoMessage(src: string): string {
  return `[video]${src}[/video]`;
}

export function parseChatMessage(content: string): ParsedChatMessage {
  const imgMatch = content.match(/^\[img\]([\s\S]+?)\[\/img\](?:\s*([\s\S]*))?$/);
  if (imgMatch) {
    const src = imgMatch[1].trim();
    const caption = imgMatch[2]?.trim() || undefined;
    return { kind: 'image', src, caption };
  }

  const voiceMatch = content.match(/^\[voice\]([\s\S]+?)\[\/voice\]$/);
  if (voiceMatch) {
    return { kind: 'voice', src: voiceMatch[1].trim() };
  }

  const videoMatch = content.match(/^\[video\]([\s\S]+?)\[\/video\]$/);
  if (videoMatch) {
    return { kind: 'video', src: videoMatch[1].trim() };
  }

  return { kind: 'text', text: content };
}

export function formatChatPreview(content: string | null | undefined): string {
  if (!content) return '';
  if (content.startsWith('[img]')) return '📷 Photo';
  if (content.startsWith('[voice]')) return '🎤 Voice message';
  if (content.startsWith('[video]')) return '🎥 Video message';
  return content;
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not encode media recording.'));
    };
    reader.onerror = () => reject(new Error('Failed to read media recording.'));
    reader.readAsDataURL(blob);
  });
}
