import React from 'react';
import { Share, Smartphone, X } from 'lucide-react';

interface InstallGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export const InstallGuideModal: React.FC<InstallGuideModalProps> = ({ open, onClose }) => {
  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 17 }}>
            <Smartphone size={18} color="var(--accent-peach)" />
            把 Sweet 装到手机桌面
          </div>
          <button className="icon-btn" onClick={onClose} style={{ width: 32, height: 32 }}>
            <X size={16} />
          </button>
        </div>

        <div style={{ background: '#FAF5EC', borderRadius: 16, padding: 14, marginBottom: 12 }}>
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6 }}>🍎 她的 iPhone（Safari 浏览器）</div>
          <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: 'var(--ink-secondary)', lineHeight: 1.7 }}>
            <li>用 iPhone 自带的 <b>Safari</b> 打开你们的专属网址。</li>
            <li>
              点击底部工具栏中间的分享图标 <Share size={13} style={{ verticalAlign: 'middle' }} />。
            </li>
            <li>向下滑动菜单，点击<b>「添加到主屏幕」</b>，右上角点<b>「添加」</b>。</li>
            <li>桌面上就会出现带爱心手账图标的 Sweet，以后全屏点开、支持通知和相册选图！</li>
          </ol>
        </div>

        <div style={{ background: '#F3F7FA', borderRadius: 16, padding: 14 }}>
          <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 6 }}>🤖 你的安卓手机（Chrome / Edge）</div>
          <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: 'var(--ink-secondary)', lineHeight: 1.7 }}>
            <li>用浏览器打开专属网址，点击右上角「⋮」菜单。</li>
            <li>选择<b>「安装应用」</b>或<b>「添加到主屏幕」</b>即可生成独立桌面图标。</li>
          </ol>
        </div>
      </div>
    </div>
  );
};
