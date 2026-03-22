import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import * as tools from "./tools.js";

const server = new McpServer({
  name: "ocado",
  version: "1.0.0",
});

server.tool(
  "ocado_login",
  "Open a browser window to log in to Ocado. Saves session cookies for future use.",
  {},
  async () => {
    const result = await tools.login();
    return { content: [{ type: "text", text: result }] };
  }
);

server.tool(
  "ocado_search",
  "Search for products on Ocado. Returns product names, prices, and IDs.",
  { query: z.string().describe("Search query, e.g. 'whole milk' or 'sourdough bread'") },
  async ({ query }) => {
    const result = await tools.search(query);
    return { content: [{ type: "text", text: result }] };
  }
);

server.tool(
  "ocado_add_to_basket",
  "Add a product to your Ocado basket by product ID.",
  {
    productId: z.string().describe("The Ocado product ID (numeric string from search results)"),
    quantity: z.number().default(1).describe("How many to add (default: 1)"),
  },
  async ({ productId, quantity }) => {
    const result = await tools.addToBasket(productId, quantity);
    return { content: [{ type: "text", text: result }] };
  }
);

server.tool(
  "ocado_remove_from_basket",
  "Remove a product from your Ocado basket by product ID.",
  {
    productId: z.string().describe("The Ocado product ID to remove"),
  },
  async ({ productId }) => {
    const result = await tools.removeFromBasket(productId);
    return { content: [{ type: "text", text: result }] };
  }
);

server.tool(
  "ocado_view_basket",
  "View the current contents of your Ocado basket including items and total.",
  {},
  async () => {
    const result = await tools.viewBasket();
    return { content: [{ type: "text", text: result }] };
  }
);

server.tool(
  "ocado_delivery_slots",
  "Check available Ocado delivery slots, showing dates, times, and prices.",
  {},
  async () => {
    const result = await tools.deliverySlots();
    return { content: [{ type: "text", text: result }] };
  }
);

server.tool(
  "ocado_order_history",
  "View your recent Ocado order history.",
  {},
  async () => {
    const result = await tools.orderHistory();
    return { content: [{ type: "text", text: result }] };
  }
);

server.tool(
  "ocado_favourites",
  "View your Ocado favourite/regular items.",
  {},
  async () => {
    const result = await tools.viewFavourites();
    return { content: [{ type: "text", text: result }] };
  }
);

server.tool(
  "ocado_lists",
  "View your Ocado shopping lists.",
  {},
  async () => {
    const result = await tools.viewLists();
    return { content: [{ type: "text", text: result }] };
  }
);

// Cleanup on exit
process.on("SIGINT", async () => {
  await tools.cleanup();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  await tools.cleanup();
  process.exit(0);
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((error) => {
  console.error("Failed to start Ocado MCP server:", error);
  process.exit(1);
});
