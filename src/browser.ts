import { chromium, Browser, BrowserContext, Page } from "playwright";
import * as fs from "fs";
import * as path from "path";

const SESSION_DIR = path.join(
  process.env.HOME || process.env.USERPROFILE || "~",
  ".ocado"
);
const SESSION_FILE = path.join(SESSION_DIR, "session.json");

export class OcadoBrowser {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private page: Page | null = null;

  private ensureSessionDir(): void {
    if (!fs.existsSync(SESSION_DIR)) {
      fs.mkdirSync(SESSION_DIR, { recursive: true });
    }
  }

  private loadCookies(): Array<{
    name: string;
    value: string;
    domain: string;
    path: string;
  }> | null {
    try {
      if (fs.existsSync(SESSION_FILE)) {
        const data = fs.readFileSync(SESSION_FILE, "utf-8");
        return JSON.parse(data);
      }
    } catch {
      // Session file corrupt or unreadable
    }
    return null;
  }

  private async saveCookies(): Promise<void> {
    if (!this.context) return;
    this.ensureSessionDir();
    const cookies = await this.context.cookies();
    fs.writeFileSync(SESSION_FILE, JSON.stringify(cookies, null, 2));
  }

  async launch(headless: boolean = true): Promise<void> {
    if (this.browser) return;

    this.browser = await chromium.launch({ headless });
    this.context = await this.browser.newContext({
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      viewport: { width: 1280, height: 800 },
    });

    const cookies = this.loadCookies();
    if (cookies) {
      await this.context.addCookies(cookies);
    }

    this.page = await this.context.newPage();
  }

  async getPage(): Promise<Page> {
    if (!this.page) {
      await this.launch();
    }
    return this.page!;
  }

  async login(): Promise<string> {
    // Login requires a visible browser so user can enter credentials
    await this.close();
    await this.launch(false);
    const page = await this.getPage();

    await page.goto("https://www.ocado.com/login", {
      waitUntil: "networkidle",
    });

    // Wait for user to complete login (detected by redirect away from login page)
    try {
      await page.waitForURL((url) => !url.toString().includes("/login"), {
        timeout: 120000,
      });
    } catch {
      return "Login timed out after 2 minutes. Please try again.";
    }

    await this.saveCookies();

    // Switch back to headless for subsequent operations
    await this.close();
    await this.launch(true);

    return "Successfully logged in to Ocado. Session saved.";
  }

  async isLoggedIn(): Promise<boolean> {
    const page = await this.getPage();
    try {
      await page.goto("https://www.ocado.com", { waitUntil: "networkidle" });
      // Check for logged-in indicators
      const loggedIn = await page
        .locator('[data-testid="userGreeting"], .user-name, [class*="loggedIn"]')
        .first()
        .isVisible({ timeout: 5000 })
        .catch(() => false);
      return loggedIn;
    } catch {
      return false;
    }
  }

  async persistSession(): Promise<void> {
    await this.saveCookies();
  }

  async close(): Promise<void> {
    if (this.page) {
      await this.page.close().catch(() => {});
      this.page = null;
    }
    if (this.context) {
      await this.context.close().catch(() => {});
      this.context = null;
    }
    if (this.browser) {
      await this.browser.close().catch(() => {});
      this.browser = null;
    }
  }
}
