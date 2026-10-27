/** Playwright's pinned Chromium works on Linux/macOS; an explicit system browser is optional. */
import {chromium} from '@playwright/test';
export function launchChromium(options={}) {
 return chromium.launch({headless:true, args:['--use-angle=swiftshader','--enable-unsafe-swiftshader'],
  ...(process.env.BROWSER_EXECUTABLE?{executablePath:process.env.BROWSER_EXECUTABLE}:{}),
  ...options,
 });
}
