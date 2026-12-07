# The Da Vinci Scriptures

A responsive, searchable reading library for the first 500 complete sermon texts, arranged in ten topic collections. Sermons 0001–0500 use Master Preacher 13.1.

## Browse

- Search all titles and sermon text.
- Narrow the library by collection.
- Open, share, or download an individual sermon.
- Read directly from a link with the query parameter sermon, for example ?sermon=0001.
- Open the Broadcast Studio from a sermon to prepare a video.

## Broadcast Studio

The studio creates local 16:9 YouTube videos and 9:16 videos for YouTube Shorts, Facebook Reels, TikTok, and Instagram Reels. Choose a sermon, edit its script, generate Kokoro Q4 narration or add local narration and visuals, preview captions, select a full sermon or section clip, then render a video and export SRT captions and platform post details. Kokoro runs in a browser worker; first use downloads its Q4 model weights from Hugging Face. Project text, post details, and voice settings stay in the current browser; audio and images are not uploaded to the site. Download generated WAV audio if you want to keep it after leaving the page. Posting to social platforms is done separately through their own apps or websites.

Browser video export uses the recording format supported by that browser, typically MP4 or WebM. Caption timing is estimated from script length and should be reviewed against the finished narration.

The public reading data is in public/data/sermons.json and currently contains sermons 0001–0500. The featured cover image is an optimized WebP export from the project's sermon artwork.

## Deploy

This site is served as Cloudflare Worker static assets. With Wrangler authenticated to the intended account, run npx wrangler deploy.

The Worker name is davinci; the workers.dev address is set by the Cloudflare account.
