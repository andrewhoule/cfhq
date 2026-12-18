import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const entryPoint = fileURLToPath(new URL("./js/maintenance-agreement-editor.js", import.meta.url));

export default class MaintenanceAgreementEditor {
  data() {
    return { permalink: "/admin/js/maintenance-agreement-editor.bundle.js", eleventyExcludeFromCollections: true };
  }

  async render() {
    const { outputFiles } = await build({
      entryPoints: [entryPoint],
      bundle: true,
      format: "esm",
      write: false,
      minify: true,
    });
    return outputFiles[0].text;
  }
}
