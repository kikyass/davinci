# The Da Vinci Scriptures

A responsive, searchable reading library for 1,000 complete sermon texts, arranged in ten topic collections. Sermons 0001–0500 use Master Preacher 13.1; sermons 0501–1000 retain the previously published text.

## Browse

- Search all titles and sermon text.
- Narrow the library by collection.
- Open, share, or download an individual sermon.
- Read directly from a link with the query parameter sermon, for example ?sermon=0001.

The public reading data is in public/data/sermons.json. The featured cover image is an optimized WebP export from the project's sermon artwork.

## Deploy

This site is served as Cloudflare Worker static assets. With Wrangler authenticated to the intended account, run npx wrangler deploy.

The Worker name is davinci; the workers.dev address is set by the Cloudflare account.