export default {
  eleventyComputed: {
    permalink: ({ env }) => env.neonSignup ? "/admin/signup/index.html" : false,
  },
};
