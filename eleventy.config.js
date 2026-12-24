import { DateTime } from 'luxon';
import { eleventyImageTransformPlugin } from '@11ty/eleventy-img';
import htmlMin from 'html-minifier-terser';
import { minify } from 'terser';
import pluginRss from '@11ty/eleventy-plugin-rss';
import postcssPlugin from '@jgarber/eleventy-plugin-postcss';
import dotenv from "dotenv";

dotenv.config();

export default function(eleventyConfig) {
	// Use PostCSS
	eleventyConfig.addPlugin(postcssPlugin);

	// RSS
	eleventyConfig.addPlugin(pluginRss);

	// Copy/pass through to build
	eleventyConfig.addPassthroughCopy('src/assets');
	eleventyConfig.addPassthroughCopy({ 'src/admin/js': 'admin/js' });
	eleventyConfig.addPassthroughCopy({ 'src/admin/img': 'admin/img' });
	eleventyConfig.addPassthroughCopy({ "src/admin/fonts/*.woff2": "admin/fonts" });
	eleventyConfig.ignores.add("src/admin/maintenance-agreements/_document.njk");
	eleventyConfig.ignores.add('src/admin/styles/**');
	eleventyConfig.addPassthroughCopy('src/robots.txt');
	eleventyConfig.addPassthroughCopy({
		'node_modules/aos/dist/aos.css': 'src/assets/vendor/aos.css',
		'node_modules/aos/dist/aos.js': 'src/assets/vendor/aos.js'
	});
	eleventyConfig.addPassthroughCopy('src/favicon.ico');
	eleventyConfig.addPassthroughCopy({
		'src/assets/favicon.svg': 'favicon.svg',
		'src/assets/apple-touch-icon.png': 'apple-touch-icon.png',
		'src/assets/manifest.json': 'manifest.json',
		'src/assets/mask-icon.svg': 'mask-icon.svg',
	});

	// Watch JS
	eleventyConfig.addWatchTarget('./src/admin/js/');
	eleventyConfig.addWatchTarget('./src/admin/styles/');

	// Minfiy HTML
	eleventyConfig.addTransform('htmlMin', function (content) {
		if ((this.page.outputPath || '').endsWith('.html')) {
			let minified = htmlMin.minify(content, {
				useShortDoctype: true,
				removeComments: true,
				collapseWhitespace: true,
			});
			return minified;
		}
		return content;
	});

	// Minify JS
	eleventyConfig.addNunjucksAsyncFilter("jsmin", async function (code, callback) {
    try {
      const minified = await minify(code);
      callback(null, minified.code);
    } catch (err) {
      console.error("Terser error: ", err);
      // Fail gracefully.
      callback(null, code);
    }
  });

	// Responsive webp images
	eleventyConfig.addPlugin(eleventyImageTransformPlugin, {
		extensions: 'html',
		formats: ['avif', 'webp', 'jpeg'],
		defaultAttributes: {
			loading: 'lazy',
			decoding: 'async',
			sizes: 'auto',
		},
		widths: [400, 800, 1600],
	});

	// Filter for limiting items
	eleventyConfig.addFilter('limit', function (arr, limit) {
		return arr.slice(0, limit);
	});

	// Filter for striping trailing slash on slugs
	eleventyConfig.addFilter("stripTrailingSlash", url => {
		return url.endsWith("/") && url !== "/" ? url.slice(0, -1) : url;
	});

	// Filter for meta
	eleventyConfig.addFilter('meta', function ({
		excerpt,
		feature_image,
		meta_description,
		meta_image,
		meta_title,
		page_url,
		site_title,
		site_url,
		title
	}) {
		const metaTitle =
			meta_title ||
			((title && page_url !== '/')
				? `${title} | ${site_title}`
				: site_title);

		const metaUrl = new URL(page_url, site_url).toString();

		const metaDescription =
			meta_description ||
			excerpt ||
			'';

		const metaImagePath =
			meta_image ??
			feature_image ??
			'/assets/img/cf-meta-image.jpg';
		const metaImage = site_url + metaImagePath;

		return {
			description: metaDescription,
			image: metaImage,
			title: metaTitle,
			url: metaUrl,
		};
	});

	// Filter for random order
	eleventyConfig.addFilter('rand', function(arr) {
    return arr
      .map(value => ({ value, sort: Math.random() }))
      .sort((a, b) => a.sort - b.sort)
      .map(({ value }) => value);
  });

	// Netlify Dev proxies a fixed targetPort, so never fall back to 8091.
	eleventyConfig.setServerOptions({
    portReassignmentRetryCount: 0,
    showAllHosts: true
  });

	// Nice Date
	eleventyConfig.addFilter("niceDate", (dateStr) => {
    if (!dateStr) return "";

    return DateTime.fromJSDate(new Date(dateStr), {
      zone: "America/New_York"
    }).toFormat("LLLL d, yyyy");
  });

	eleventyConfig.addFilter("niceDate", (value) => {
		if (!value) return "";

		const zone = "America/New_York";

		// 1) If Eleventy gives us a JS Date (common)
		if (value instanceof Date) {
			// Build a *date-only* Luxon value using UTC parts to avoid timezone shifting
			const dt = DateTime.fromObject(
				{
					year: value.getUTCFullYear(),
					month: value.getUTCMonth() + 1,
					day: value.getUTCDate(),
				},
				{ zone }
			);
			return dt.toFormat("LLLL d, yyyy");
		}

		// 2) If it's a string:
		if (typeof value === "string") {
			const s = value.trim();

			// If it's date-only (YYYY-MM-DD), parse as date in the target zone (no shifting)
			if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
				const dt = DateTime.fromISO(s, { zone });
				return dt.toFormat("LLLL d, yyyy");
			}

			// Otherwise try parsing as a full ISO timestamp first
			let dt = DateTime.fromISO(s, { setZone: true }).setZone(zone);
			if (!dt.isValid) {
				// Fallback: try JS Date parsing if it’s something else (last resort)
				const js = new Date(s);
				if (isNaN(js)) return "";
				dt = DateTime.fromJSDate(js, { zone });
			}

			return dt.toFormat("LLLL d, yyyy");
		}

		// Unknown type
		return "";
	});
};

export const config = {
	dir: {
    includes: '_includes',
		input: 'src',
    output: '_site',
	}
};
