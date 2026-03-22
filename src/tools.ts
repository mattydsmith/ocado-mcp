import { OcadoBrowser } from "./browser.js";
import type { Page } from "playwright";

const browser = new OcadoBrowser();

async function withPage<T>(fn: (page: Page) => Promise<T>): Promise<T> {
  const page = await browser.getPage();
  try {
    const result = await fn(page);
    await browser.persistSession();
    return result;
  } catch (error) {
    throw error;
  }
}

export async function login(): Promise<string> {
  return browser.login();
}

export async function search(query: string): Promise<string> {
  return withPage(async (page) => {
    await page.goto(
      `https://www.ocado.com/search?entry=${encodeURIComponent(query)}`,
      { waitUntil: "networkidle" }
    );

    // Wait for product results to load
    await page
      .waitForSelector('[data-testid="productCard"], .fop-item, [class*="product"]', {
        timeout: 10000,
      })
      .catch(() => {});

    // Extract product data from the page
    const products = await page.evaluate(() => {
      const items: Array<{
        name: string;
        price: string;
        unitPrice: string;
        id: string;
        available: boolean;
      }> = [];

      // Try multiple selectors for product cards
      const cards = document.querySelectorAll(
        '[data-testid="productCard"], .fop-item, [class*="productLi"]'
      );

      cards.forEach((card) => {
        const nameEl =
          card.querySelector('[data-testid="productTitle"], .fop-title, h4, h3') as HTMLElement;
        const priceEl =
          card.querySelector('[data-testid="productPrice"], .fop-price, [class*="price"]') as HTMLElement;
        const unitPriceEl =
          card.querySelector('[data-testid="unitPrice"], .fop-unit-price, [class*="unitPrice"]') as HTMLElement;
        const linkEl = card.querySelector("a[href*='/products/']") as HTMLAnchorElement;

        const name = nameEl?.textContent?.trim() || "";
        const price = priceEl?.textContent?.trim() || "";
        const unitPrice = unitPriceEl?.textContent?.trim() || "";

        // Extract product ID from URL
        let id = "";
        if (linkEl?.href) {
          const match = linkEl.href.match(/\/products\/[^/]+\/(\d+)/);
          if (match) id = match[1];
        }

        if (name) {
          items.push({
            name,
            price,
            unitPrice,
            id,
            available: !card.textContent?.includes("Unavailable"),
          });
        }
      });

      return items;
    });

    if (products.length === 0) {
      return `No products found for "${query}". You may need to log in first (use ocado_login).`;
    }

    const results = products
      .slice(0, 20)
      .map(
        (p, i) =>
          `${i + 1}. ${p.name}\n   Price: ${p.price}${p.unitPrice ? ` (${p.unitPrice})` : ""}\n   ID: ${p.id}\n   ${p.available ? "In stock" : "Unavailable"}`
      )
      .join("\n\n");

    return `Found ${products.length} products for "${query}":\n\n${results}`;
  });
}

export async function addToBasket(
  productId: string,
  quantity: number = 1
): Promise<string> {
  return withPage(async (page) => {
    await page.goto(
      `https://www.ocado.com/products/-/${productId}`,
      { waitUntil: "networkidle" }
    );

    const productName = await page
      .locator("h1, [data-testid='productTitle']")
      .first()
      .textContent()
      .catch(() => "Unknown product");

    // Click add to basket button
    const addButton = page.locator(
      'button:has-text("Add"), [data-testid="addButton"], [class*="addToBasket"]'
    );

    try {
      await addButton.first().click({ timeout: 5000 });
    } catch {
      return `Could not add product ${productId} to basket. It may be unavailable or require login.`;
    }

    // Set quantity if more than 1
    if (quantity > 1) {
      for (let i = 1; i < quantity; i++) {
        const increaseBtn = page.locator(
          'button[aria-label*="increase"], button[aria-label*="Increase"], [data-testid="increaseQuantity"]'
        );
        await increaseBtn.first().click({ timeout: 3000 }).catch(() => {});
      }
    }

    return `Added ${quantity}x ${productName?.trim()} (ID: ${productId}) to basket.`;
  });
}

export async function removeFromBasket(productId: string): Promise<string> {
  return withPage(async (page) => {
    await page.goto("https://www.ocado.com/trolley", {
      waitUntil: "networkidle",
    });

    // Find and remove the item
    const item = page.locator(`[data-sku="${productId}"], [href*="${productId}"]`).first();
    const removeBtn = item.locator(
      'button:has-text("Remove"), [aria-label*="remove"], [aria-label*="Remove"]'
    );

    try {
      await removeBtn.click({ timeout: 5000 });
      return `Removed product ${productId} from basket.`;
    } catch {
      return `Could not find product ${productId} in basket.`;
    }
  });
}

export async function viewBasket(): Promise<string> {
  return withPage(async (page) => {
    await page.goto("https://www.ocado.com/trolley", {
      waitUntil: "networkidle",
    });

    const basketData = await page.evaluate(() => {
      const items: Array<{ name: string; quantity: string; price: string }> = [];

      const rows = document.querySelectorAll(
        '[data-testid="trolleyItem"], .trolley-item, [class*="trolleyProduct"]'
      );

      rows.forEach((row) => {
        const nameEl = row.querySelector(
          '[data-testid="productTitle"], h4, h3, a[href*="/products/"]'
        ) as HTMLElement;
        const qtyEl = row.querySelector(
          '[data-testid="quantity"], input[type="number"], [class*="quantity"]'
        ) as HTMLInputElement;
        const priceEl = row.querySelector(
          '[data-testid="productPrice"], [class*="price"]'
        ) as HTMLElement;

        items.push({
          name: nameEl?.textContent?.trim() || "Unknown",
          quantity: qtyEl?.value || qtyEl?.textContent?.trim() || "1",
          price: priceEl?.textContent?.trim() || "",
        });
      });

      const totalEl = document.querySelector(
        '[data-testid="trolleyTotal"], [class*="totalPrice"], [class*="orderTotal"]'
      ) as HTMLElement;
      const total = totalEl?.textContent?.trim() || "Unknown";

      return { items, total };
    });

    if (basketData.items.length === 0) {
      return "Your basket is empty.";
    }

    const itemList = basketData.items
      .map((item, i) => `${i + 1}. ${item.name} (x${item.quantity}) - ${item.price}`)
      .join("\n");

    return `Basket contents:\n\n${itemList}\n\nTotal: ${basketData.total}`;
  });
}

export async function deliverySlots(): Promise<string> {
  return withPage(async (page) => {
    await page.goto("https://www.ocado.com/delivery/home/slots", {
      waitUntil: "networkidle",
    });

    // Wait for slot data to load
    await page
      .waitForSelector('[class*="slot"], [data-testid*="slot"], .delivery-slot', {
        timeout: 10000,
      })
      .catch(() => {});

    const slots = await page.evaluate(() => {
      const results: Array<{
        date: string;
        time: string;
        price: string;
        available: boolean;
      }> = [];

      const slotElements = document.querySelectorAll(
        '[class*="slot"], [data-testid*="slot"], .delivery-slot'
      );

      slotElements.forEach((el) => {
        const text = el.textContent || "";
        const isAvailable =
          !text.includes("Sold out") && !text.includes("Unavailable");

        // Try to extract structured data
        const dateEl = el.querySelector('[class*="date"], [class*="day"]') as HTMLElement;
        const timeEl = el.querySelector('[class*="time"]') as HTMLElement;
        const priceEl = el.querySelector('[class*="price"], [class*="charge"]') as HTMLElement;

        results.push({
          date: dateEl?.textContent?.trim() || "",
          time: timeEl?.textContent?.trim() || "",
          price: priceEl?.textContent?.trim() || "",
          available: isAvailable,
        });
      });

      return results;
    });

    if (slots.length === 0) {
      return "Could not load delivery slots. You may need to log in first.";
    }

    const available = slots.filter((s) => s.available);
    const slotList = available
      .slice(0, 15)
      .map(
        (s, i) =>
          `${i + 1}. ${s.date} ${s.time} - ${s.price || "Free"}`
      )
      .join("\n");

    return `Available delivery slots:\n\n${slotList}\n\n${available.length} slots available out of ${slots.length} total.`;
  });
}

export async function orderHistory(): Promise<string> {
  return withPage(async (page) => {
    await page.goto("https://www.ocado.com/orders", {
      waitUntil: "networkidle",
    });

    const orders = await page.evaluate(() => {
      const results: Array<{
        date: string;
        total: string;
        status: string;
        orderNumber: string;
      }> = [];

      const orderEls = document.querySelectorAll(
        '[data-testid="orderCard"], [class*="orderItem"], [class*="order-card"]'
      );

      orderEls.forEach((el) => {
        const dateEl = el.querySelector('[class*="date"], time') as HTMLElement;
        const totalEl = el.querySelector('[class*="total"], [class*="price"]') as HTMLElement;
        const statusEl = el.querySelector('[class*="status"]') as HTMLElement;
        const numberEl = el.querySelector('[class*="orderNumber"], [class*="reference"]') as HTMLElement;

        results.push({
          date: dateEl?.textContent?.trim() || "",
          total: totalEl?.textContent?.trim() || "",
          status: statusEl?.textContent?.trim() || "",
          orderNumber: numberEl?.textContent?.trim() || "",
        });
      });

      return results;
    });

    if (orders.length === 0) {
      return "No orders found. You may need to log in first.";
    }

    const orderList = orders
      .slice(0, 10)
      .map(
        (o, i) =>
          `${i + 1}. ${o.date} - ${o.total} (${o.status})${o.orderNumber ? ` #${o.orderNumber}` : ""}`
      )
      .join("\n");

    return `Recent orders:\n\n${orderList}`;
  });
}

export async function viewFavourites(): Promise<string> {
  return withPage(async (page) => {
    await page.goto("https://www.ocado.com/favourites", {
      waitUntil: "networkidle",
    });

    const items = await page.evaluate(() => {
      const results: Array<{ name: string; price: string; id: string }> = [];

      const cards = document.querySelectorAll(
        '[data-testid="productCard"], .fop-item, [class*="productLi"]'
      );

      cards.forEach((card) => {
        const nameEl = card.querySelector(
          '[data-testid="productTitle"], .fop-title, h4, h3'
        ) as HTMLElement;
        const priceEl = card.querySelector(
          '[data-testid="productPrice"], .fop-price, [class*="price"]'
        ) as HTMLElement;
        const linkEl = card.querySelector("a[href*='/products/']") as HTMLAnchorElement;

        let id = "";
        if (linkEl?.href) {
          const match = linkEl.href.match(/\/products\/[^/]+\/(\d+)/);
          if (match) id = match[1];
        }

        results.push({
          name: nameEl?.textContent?.trim() || "",
          price: priceEl?.textContent?.trim() || "",
          id,
        });
      });

      return results;
    });

    if (items.length === 0) {
      return "No favourites found. You may need to log in first.";
    }

    const list = items
      .slice(0, 30)
      .map((item, i) => `${i + 1}. ${item.name} - ${item.price} (ID: ${item.id})`)
      .join("\n");

    return `Your favourites (${items.length} items):\n\n${list}`;
  });
}

export async function viewLists(): Promise<string> {
  return withPage(async (page) => {
    await page.goto("https://www.ocado.com/lists", {
      waitUntil: "networkidle",
    });

    const lists = await page.evaluate(() => {
      const results: Array<{ name: string; itemCount: string }> = [];

      const listEls = document.querySelectorAll(
        '[data-testid="shoppingList"], [class*="listCard"], [class*="list-item"]'
      );

      listEls.forEach((el) => {
        const nameEl = el.querySelector("h3, h4, [class*='name']") as HTMLElement;
        const countEl = el.querySelector("[class*='count'], [class*='items']") as HTMLElement;

        results.push({
          name: nameEl?.textContent?.trim() || "",
          itemCount: countEl?.textContent?.trim() || "",
        });
      });

      return results;
    });

    if (lists.length === 0) {
      return "No shopping lists found. You may need to log in first.";
    }

    const listStr = lists
      .map((l, i) => `${i + 1}. ${l.name}${l.itemCount ? ` (${l.itemCount})` : ""}`)
      .join("\n");

    return `Your shopping lists:\n\n${listStr}`;
  });
}

export async function cleanup(): Promise<void> {
  await browser.close();
}
