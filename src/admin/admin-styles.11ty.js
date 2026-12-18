import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";

const input = fileURLToPath(new URL("./styles/admin.css", import.meta.url));

export default class AdminStyles {
  data() {
    return { permalink: "/admin/styles/admin.css", eleventyExcludeFromCollections: true };
  }

  async render() {
    const source = await readFile(input, "utf8");
    return (await postcss([tailwind()]).process(source, { from: input })).css;
  }
}
