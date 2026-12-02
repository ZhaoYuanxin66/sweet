import React, { useRef, useState } from 'react';
import { ImagePlus, MapPin, MessageCircle, Send, Trash2, X } from 'lucide-react';
import type { DailyPost, MediaRecord, PartnerProfile, PartnerRole } from '../../shared/types.js';
import { api } from '../lib/api.js';
import { processImageFile } from '../lib/mediaUtils.js';
import { AudioPlayerPill, AudioRecorderButton } from './AudioNoteBar.js';
import { Lightbox } from './Lightbox.js';

interface DailyTabProps {
  myRole: PartnerRole;
  partners: { him: PartnerProfile; her: PartnerProfile };
  posts: DailyPost[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

const QUICK_EMOJIS = ['❤️', '🥺', '🥰', '🫂', '✨'];

export const DailyTab: React.FC<DailyTabProps> = ({ myRole, partners, posts, onRefresh, onToast }) => {
  const [content, setContent] = useState('');
  const [pendingImages, setPendingImages] = useState<MediaRecord[]>([]);
  const [pendingAudio, setPendingAudio] = useState<MediaRecord | null>(null);
  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSelectPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploading(true);
    try {
      const uploaded: MediaRecord[] = [];
      for (const f of files.slice(0, 9 - pendingImages.length)) {
        const processed = await processImageFile(f);
        const rec = await api.uploadMedia({
          file: processed.fullBlob,
          thumb: processed.thumbBlob,
          filename: processed.filename,
          kind: 'image',
          uploaderRole: myRole,
          width: processed.width,
          height: processed.height
        });
        uploaded.push(rec);
      }
      setPendingImages((prev) => [...prev, ...uploaded]);
    } catch (err) {
      onToast(err instanceof Error ? err.message : '照片处理失败');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handlePublish = async () => {
    if (!content.trim() && pendingImages.length === 0 && !pendingAudio) {
      onToast('写几句话、选张照片或者录段语音再发吧');
      return;
    }
    setPublishing(true);
    try {
      await api.createDailyPost({
        authorRole: myRole,
        content: content.trim(),
        mediaIds: pendingImages.map((m) => m.id),
        audioId: pendingAudio?.id ?? null,
        city: partners[myRole].city ?? null
      });
      setContent('');
      setPendingImages([]);
      setPendingAudio(null);
      await onRefresh();
      onToast('日常碎碎念已贴上墙 ✨');
    } catch (err) {
      onToast(err instanceof Error ? err.message : '发布失败');
    } finally {
      setPublishing(false);
    }
  };

  const handleReact = async (postId: string, emoji: string) => {
    try {
      await api.toggleReaction(postId, myRole, emoji);
      await onRefresh();
    } catch {
      onToast('操作失败');
    }
  };

  const handleSendComment = async (postId: string) => {
    const text = (commentInputs[postId] || '').trim();
    if (!text) return;
    try {
      await api.addComment(postId, myRole, text);
      setCommentInputs((prev) => ({ ...prev, [postId]: '' }));
      await onRefresh();
    } catch {
      onToast('评论发送失败');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Composer Card */}
      <div className="paper-card washi-tape">
        <textarea
          className="input-warm"
          rows={3}
          placeholder={`记录此刻的小日常，发给 ${partners[myRole === 'him' ? 'her' : 'him'].nickname} 看...`}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          style={{ resize: 'none', marginBottom: 10 }}
        />

        {pendingImages.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 10 }}>
            {pendingImages.map((img) => (
              <div key={img.id} style={{ position: 'relative', aspectRatio: '1', borderRadius: 12, overflow: 'hidden' }}>
                <img src={img.thumbUrl || img.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                <button
                  type="button"
                  onClick={() => setPendingImages((prev) => prev.filter((x) => x.id !== img.id))}
                  style={{
                    position: 'absolute',
                    top: 4,
                    right: 4,
                    width: 22,
                    height: 22,
                    borderRadius: '50%',
                    background: 'rgba(0,0,0,0.55)',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        )}

        {pendingAudio && (
          <div style={{ marginBottom: 10 }}>
            <AudioPlayerPill
              src={pendingAudio.url}
              durationSec={pendingAudio.durationSec}
              onRemove={() => setPendingAudio(null)}
            />
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={handleSelectPhotos}
            />
            <button
              type="button"
              className="btn-soft"
              style={{ fontSize: 13 }}
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
            >
              <ImagePlus size={15} />
              {uploading ? '压缩上传中...' : '选照片'}
            </button>
            {!pendingAudio && (
              <AudioRecorderButton
                onError={onToast}
                onRecorded={async (res) => {
                  try {
                    const rec = await api.uploadMedia({
                      file: res.blob,
                      filename: res.filename,
                      kind: 'audio',
                      uploaderRole: myRole,
                      durationSec: res.durationSec
                    });
                    setPendingAudio(rec);
                  } catch {
                    onToast('语音上传失败');
                  }
                }}
              />
            )}
          </div>

          <button className="btn-primary" onClick={handlePublish} disabled={publishing || uploading}>
            <Send size={14} />
            {publishing ? '发送中...' : '贴上墙'}
          </button>
        </div>
      </div>

      {/* Timeline Feed */}
      {posts.map((post) => {
        const author = partners[post.authorRole];
        return (
          <article key={post.id} className="paper-card" style={{ padding: '16px 16px 14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: '50%',
                    background: post.authorRole === 'him' ? '#DDEAF6' : '#FADAD1',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden'
                  }}
                >
                  {author.avatarUrl ? (
                    <img src={author.avatarUrl} alt={author.nickname} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : post.authorRole === 'him' ? (
                    '👦🏻'
                  ) : (
                    '👧🏻'
                  )}
                </div>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>{author.nickname}</div>
                  <div style={{ fontSize: 11, color: 'var(--ink-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span>
                      {new Date(post.createdAt).toLocaleString('zh-CN', {
                        month: 'numeric',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </span>
                    {post.city && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                        <MapPin size={10} /> {post.city}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {post.authorRole === myRole && (
                <button
                  onClick={async () => {
                    if (window.confirm('确定删除这条日常吗？')) {
                      await api.deleteDailyPost(post.id);
                      await onRefresh();
                    }
                  }}
                  style={{ color: 'var(--ink-muted)', padding: 4 }}
                  title="删除"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>

            {post.content && (
              <div style={{ fontSize: 15, whiteSpace: 'pre-wrap', marginBottom: post.media.length || post.audio ? 10 : 6 }}>
                {post.content}
              </div>
            )}

            {post.audio && (
              <div style={{ marginBottom: 10 }}>
                <AudioPlayerPill src={post.audio.url} durationSec={post.audio.durationSec} />
              </div>
            )}

            {post.media.length > 0 && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: post.media.length === 1 ? '1fr' : post.media.length === 2 ? '1fr 1fr' : 'repeat(3, 1fr)',
                  gap: 6,
                  marginBottom: 12
                }}
              >
                {post.media.map((m) => (
                  <img
                    key={m.id}
                    src={m.thumbUrl || m.url}
                    alt=""
                    loading="lazy"
                    onClick={() => setLightboxSrc(m.url)}
                    style={{
                      width: '100%',
                      aspectRatio: post.media.length === 1 ? 'auto' : '1',
                      maxHeight: post.media.length === 1 ? 340 : undefined,
                      objectFit: 'cover',
                      borderRadius: 14,
                      cursor: 'zoom-in',
                      background: '#F3EAD8'
                    }}
                  />
                ))}
              </div>
            )}

            {/* Reactions Bar */}
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6, paddingTop: 6 }}>
              {QUICK_EMOJIS.map((emoji) => {
                const count = post.reactions.filter((r) => r.emoji === emoji).length;
                const mine = post.reactions.some((r) => r.emoji === emoji && r.role === myRole);
                return (
                  <button
                    key={emoji}
                    onClick={() => handleReact(post.id, emoji)}
                    style={{
                      padding: '4px 9px',
                      borderRadius: 999,
                      fontSize: 13,
                      background: mine ? 'var(--accent-peach-soft)' : '#F6EFE3',
                      border: mine ? '1px solid rgba(224,122,95,0.4)' : '1px solid transparent'
                    }}
                  >
                    {emoji} {count > 0 ? count : ''}
                  </button>
                );
              })}
            </div>

            {/* Comments */}
            {(post.comments.length > 0 || true) && (
              <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px dashed var(--border-warm)' }}>
                {post.comments.map((c) => (
                  <div key={c.id} style={{ fontSize: 13, marginBottom: 5 }}>
                    <span style={{ fontWeight: 700, color: 'var(--ink-primary)' }}>{partners[c.authorRole].nickname}：</span>
                    <span style={{ color: 'var(--ink-secondary)' }}>{c.content}</span>
                  </div>
                ))}

                <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                  <input
                    className="input-warm"
                    style={{ padding: '7px 12px', fontSize: 13 }}
                    placeholder="回复一句..."
                    value={commentInputs[post.id] || ''}
                    onChange={(e) => setCommentInputs((prev) => ({ ...prev, [post.id]: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSendComment(post.id);
                    }}
                  />
                  <button
                    className="btn-soft"
                    style={{ padding: '7px 12px', fontSize: 13, flexShrink: 0 }}
                    onClick={() => handleSendComment(post.id)}
                  >
                    <MessageCircle size={14} />
                  </button>
                </div>
              </div>
            )}
          </article>
        );
      })}

      <Lightbox src={lightboxSrc} onClose={() => setLightboxSrc(null)} />
    </div>
  );
};
