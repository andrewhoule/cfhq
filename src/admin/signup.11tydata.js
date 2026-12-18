export default {
  eleventyComputed: {
    permalink: ({ env }) => env.neonSignup ? "/signup/index.html" : false,
  },
};
