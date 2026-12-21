import { expect, test } from './fixtures';

test.use({ serviceWorkers: 'allow' });

test('serves PWA manifest, custom PNG icons, and versioned service worker cleanly', async ({
  request,
}) => {
  const manifestRes = await request.get('/manifest.webmanifest');
  expect(manifestRes.status()).toBe(200);
  const manifest = (await manifestRes.json()) as {
    display: string;
    theme_color: string;
    background_color: string;
    icons: { src: string; sizes: string; purpose: string }[];
  };
  expect(manifest.display).toBe('standalone');
  expect(manifest.theme_color).toBe('#171311');
  expect(manifest.background_color).toBe('#171311');
  expect(manifest.icons.some((i) => i.sizes === '192x192' && i.purpose === 'any')).toBe(true);
  expect(manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'any')).toBe(true);
  expect(
    manifest.icons.some((i) => i.src === '/pwa/icon-512-maskable.png' && i.purpose === 'maskable'),
  ).toBe(true);

  for (const icon of [...manifest.icons.map((i) => i.src), '/pwa/apple-touch-icon.png']) {
    const res = await request.get(icon);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('image/png');
  }

  const swRes = await request.get('/sw.js');
  expect(swRes.status()).toBe(200);
  expect(swRes.headers()['cache-control']).toContain('no-cache');
  const swText = await swRes.text();
  expect(swText).toContain('SKIP_WAITING');
  expect(swText).toContain('bomb-cat-');
});

test('registers service worker in production and supports native one-tap install', async ({
  page,
  browserName,
}) => {
  await page.goto('/');
  const installBtn = page.locator('#lobbyPwaInstall');
  await expect(installBtn).toBeVisible();

  if (browserName === 'chromium') {
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const reg = await navigator.serviceWorker.getRegistration('/');
          return Boolean(reg && (reg.active || reg.installing || reg.waiting));
        }),
      )
      .toBe(true);
  }

  await page.evaluate(() => {
    const win = window as Window & { __pwaPromptCalled?: number };
    win.__pwaPromptCalled = 0;
    const ev = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
      prompt(): Promise<void>;
      userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
    };
    ev.prompt = async () => {
      win.__pwaPromptCalled = (win.__pwaPromptCalled ?? 0) + 1;
    };
    ev.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(ev);
  });

  await expect(installBtn).toContainText('一键装到桌面');
  await installBtn.tap();
  await expect
    .poll(() =>
      page.evaluate(() => (window as Window & { __pwaPromptCalled?: number }).__pwaPromptCalled),
    )
    .toBe(1);
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  await expect(installBtn).toHaveCount(0);
});

test('shows tailored step-by-step install guide on WeChat and iOS Safari', async ({ browser }) => {
  const wxContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.48',
  });
  const wxPage = await wxContext.newPage();
  await wxPage.goto('/');
  await wxPage.locator('#lobbyPwaInstall').tap();
  const wxDialog = wxPage.getByRole('dialog');
  await expect(wxDialog).toBeVisible();
  await expect(wxDialog).toContainText('在默认浏览器打开');
  await expect(wxDialog.getByRole('button', { name: '复制网址' })).toBeVisible();
  await wxContext.close();

  const iosContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
  });
  const iosPage = await iosContext.newPage();
  await iosPage.goto('/');
  await iosPage.locator('#lobbyPwaInstall').tap();
  const iosDialog = iosPage.getByRole('dialog');
  await expect(iosDialog).toBeVisible();
  await expect(iosDialog).toContainText('分享');
  await expect(iosDialog).toContainText('添加到主屏幕');
  await iosContext.close();
});
