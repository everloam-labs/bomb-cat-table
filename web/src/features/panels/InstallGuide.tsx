import {
  ArrowUpRight,
  Check,
  Compass,
  Copy,
  Download,
  MoreHorizontal,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { back } from '../../app/store';
import { copyAppUrl, triggerInstall, usePwa, type InstallPlatform } from '../../services/pwa';
import { Button } from '../../ui/Button';
import { Sheet } from '../../ui/Sheet';

function StepCard({
  step,
  icon,
  title,
  detail,
}: {
  step: number;
  icon: ReactNode;
  title: ReactNode;
  detail: ReactNode;
}) {
  return (
    <li className="flex items-start gap-3 rounded-2xl border border-gold/25 bg-[#12251e]/85 p-3 shadow-sm">
      <span
        aria-hidden
        className="grid size-7 shrink-0 place-items-center rounded-full border border-ink bg-gold text-sm font-black text-ink shadow-xs"
      >
        {step}
      </span>
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="flex flex-wrap items-center gap-1.5 font-bold text-[#fff5dc]">
          {title}
          <span
            aria-hidden
            className="inline-flex items-center justify-center rounded-lg border border-gold/35 bg-ink/75 px-1.5 py-0.5 text-gold"
          >
            {icon}
          </span>
        </p>
        <p className="text-xs leading-relaxed text-[#cfe0d7] desk:text-sm">{detail}</p>
      </div>
    </li>
  );
}

function PlatformSteps({ platform }: { platform: InstallPlatform }) {
  if (platform === 'wechat') {
    return (
      <>
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-gold/45 bg-gold/12 px-3.5 py-2.5 text-xs text-[#ffe8b3] desk:text-sm">
          <span>微信内无法直接装桌面，先点右上角跳到系统浏览器即可</span>
          <ArrowUpRight aria-hidden className="size-5 shrink-0 text-gold" />
        </div>
        <ol className="grid gap-2.5">
          <StepCard
            step={1}
            icon={<MoreHorizontal className="size-4" />}
            title="点右上角「⋯」按钮"
            detail="在弹出菜单里选「在默认浏览器打开」（苹果选 Safari，安卓选自带浏览器 / Chrome）。"
          />
          <StepCard
            step={2}
            icon={<Download className="size-4" />}
            title="在浏览器里点「装到桌面」"
            detail="打开后直接点大厅底部的「装到桌面」，就能像 App 一样全屏秒开、离线玩单机。"
          />
        </ol>
      </>
    );
  }
  if (platform === 'ios-safari') {
    return (
      <ol className="grid gap-2.5">
        <StepCard
          step={1}
          icon={<Share className="size-4 text-[#6ec6ff]" />}
          title="点屏幕底部「分享」按钮"
          detail="在 Safari 最下方工具栏正中间，是一个带向上箭头的方框图标。"
        />
        <StepCard
          step={2}
          icon={<PlusSquare className="size-4 text-mint" />}
          title="往下滑，点「添加到主屏幕」"
          detail="如果第一屏没看到，轻轻向上滑一下菜单就能找到「添加到主屏幕」。"
        />
        <StepCard
          step={3}
          icon={<Check className="size-4 text-gold" />}
          title="点右上角「添加」完成！"
          detail="桌面上立刻出现「炸弹猫」图标，以后直接点图标全屏开局。"
        />
      </ol>
    );
  }
  if (platform === 'ios-other') {
    return (
      <ol className="grid gap-2.5">
        <StepCard
          step={1}
          icon={<Compass className="size-4 text-[#6ec6ff]" />}
          title="点下方复制网址，用 Safari 打开"
          detail="苹果手机只支持自带的 Safari 浏览器添加到主屏幕，粘贴打开即可。"
        />
        <StepCard
          step={2}
          icon={<Share className="size-4 text-gold" />}
          title="在 Safari 点底部「分享」→「添加到主屏幕」"
          detail="点右上角「添加」后，桌面就会出现炸弹猫图标，全屏畅玩。"
        />
      </ol>
    );
  }
  return (
    <ol className="grid gap-2.5">
      <StepCard
        step={1}
        icon={<MoreVertical className="size-4" />}
        title="点浏览器菜单按钮"
        detail="通常在屏幕右上角或底部（⋮ 或 ☰ 图标）。"
      />
      <StepCard
        step={2}
        icon={<PlusSquare className="size-4 text-gold" />}
        title="选「添加到主屏幕」或「安装应用」"
        detail="确认后桌面就会出现「炸弹猫」图标（使用 Chrome / Edge 浏览器支持一键弹窗安装）。"
      />
    </ol>
  );
}

export function InstallGuide({
  inline = false,
  onClose = back,
}: {
  inline?: boolean;
  onClose?: () => void;
}) {
  const platform = usePwa((x) => x.platform);
  const showCopy = platform !== 'ios-safari';
  const buttons = (
    <>
      {showCopy && (
        <Button tone="wood" onClick={() => void copyAppUrl()}>
          <Copy size={16} aria-hidden />
          复制网址
        </Button>
      )}
      <Button tone="gold" onClick={onClose}>
        知道了
      </Button>
    </>
  );
  const content = (
    <div className="grid gap-3">
      <div className="flex items-center gap-3 rounded-2xl border border-gold/30 bg-[#1a332a]/90 p-3">
        <img
          src="/pwa/icon-192.png"
          alt="炸弹猫桌面图标"
          className="size-12 shrink-0 rounded-[14px] border-2 border-gold/65 shadow-md"
        />
        <div className="min-w-0">
          <strong className="block text-base text-[#ffe6a3]">炸弹猫</strong>
          <p className="text-xs text-[#cfe0d7] desk:text-sm">
            无地址栏全屏 · 离线能玩单机 · 自动静默更新
          </p>
        </div>
      </div>
      <PlatformSteps platform={platform} />
    </div>
  );
  const title = '装到桌面 · 像 App 一样玩';
  if (!inline)
    return (
      <Sheet title={title} onClose={onClose} footer={buttons}>
        {content}
      </Sheet>
    );
  return (
    <article
      aria-label={title}
      data-install-guide=""
      className="relative mx-auto flex h-full min-h-0 w-full max-w-md flex-col justify-center gap-3 text-sm"
    >
      <h2 className="text-center text-lg font-black text-gold">{title}</h2>
      <div className="min-h-0 overflow-y-auto overscroll-contain">{content}</div>
      <footer className="flex gap-2 [&>button]:flex-1">{buttons}</footer>
    </article>
  );
}

export function PwaLobbyBar() {
  const installed = usePwa((x) => x.installed);
  const canNativeInstall = usePwa((x) => x.canNativeInstall);
  const installing = usePwa((x) => x.installing);

  if (installed) return null;

  return (
    <button
      type="button"
      id="lobbyPwaInstall"
      disabled={installing}
      onClick={() => void triggerInstall()}
      className="wood group flex min-h-10 w-full items-center justify-between gap-2 rounded-[14px] border border-gold/40 px-2.5 py-1.5 text-left text-cream transition-colors hover:border-gold/75 active:scale-[0.99] compact:min-h-9 compact:py-0.5 tablet:min-h-12 desk:min-h-11 desk:px-3 flat:min-h-9"
    >
      <span className="flex min-w-0 items-center gap-2">
        <img
          src="/pwa/icon-192.png"
          alt=""
          aria-hidden
          className="size-7 shrink-0 rounded-lg border border-gold/50 shadow-xs"
        />
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-xs font-bold text-[#ffe6a3] desk:text-sm">
            {canNativeInstall ? '一键装到桌面' : '装到手机桌面'}
          </span>
          <small className="block truncate text-[10px] text-[#d6c5ad] desk:text-[14px] compact:hidden flat:hidden">
            全屏像 App 一样玩 · 离线可单机
          </small>
        </span>
      </span>
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-gold/55 bg-gold/15 px-2.5 py-1 text-[11px] font-bold text-gold group-hover:bg-gold/25 desk:text-xs">
        <Download size={13} aria-hidden />
        {installing ? '安装中…' : canNativeInstall ? '一键安装' : '装到桌面'}
      </span>
    </button>
  );
}

export function PwaSettingsRow({ guide }: { guide: () => void }) {
  const installed = usePwa((x) => x.installed);
  const canNativeInstall = usePwa((x) => x.canNativeInstall);

  if (installed) return null;

  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border border-gold/20 bg-black/20 px-3 py-2 text-xs compact:contents flat:contents">
      <span className="flex min-w-0 items-center gap-1.5 text-cream/90 compact:hidden flat:hidden">
        <Smartphone size={15} aria-hidden className="shrink-0 text-gold" />
        <span className="truncate">装到桌面 · 全屏畅玩</span>
      </span>
      <Button
        size="compact"
        tone="forest"
        className="shrink-0 whitespace-nowrap flat:col-span-full"
        onClick={() => void triggerInstall(guide)}
      >
        <Download size={14} aria-hidden />
        {canNativeInstall ? '一键安装' : '装到桌面'}
      </Button>
    </div>
  );
}
