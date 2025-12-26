const express = require('express');
const axios = require('axios');
const cheerio = require('cheerio');
const path = require('path');
const url = require('url');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.json());

// Helper to rewrite URLs
function rewriteUrl(originalUrl, baseUrl) {
    if (!originalUrl) return originalUrl;
    try {
        const absoluteUrl = new URL(originalUrl, baseUrl).href;
        return `/proxy?url=${encodeURIComponent(absoluteUrl)}`;
    } catch (e) {
        return originalUrl;
    }
}

app.get('/proxy', async (req, res) => {
    const targetUrl = req.query.url;

    if (!targetUrl) {
        return res.status(400).send('URL parameter is required');
    }

    try {
        // Validate URL
        new URL(targetUrl);
    } catch (e) {
        return res.status(400).send('Invalid URL format');
    }

    try {
        console.log(`Proxying: ${targetUrl}`);
        
        // Fetch the external content
        const response = await axios.get(targetUrl, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
            },
            responseType: 'arraybuffer' // Handle binary data correctly if needed, though we focus on HTML
        });

        const contentType = response.headers['content-type'] || '';

        // If it's HTML, we need to rewrite links
        if (contentType.includes('text/html')) {
            const html = response.data.toString('utf-8'); // Assuming utf-8 for simplicity, realistic proxies need charset detection
            const $ = cheerio.load(html);
            
            // Rewrite links
            $('a').each((i, el) => {
                const href = $(el).attr('href');
                if (href) $(el).attr('href', rewriteUrl(href, targetUrl));
            });

            // Rewrite sources (images, scripts, etc.)
            // Note: For a full proxy, we'd need to proxy these assets too. 
            // For now, let's try to rewrite them to absolute URLs so the browser loads them directly if possible, 
            // OR proxy them if we want to bypass filters completely. 
            // To be safe against filters, we should proxy EVERYTHING.
            
            $('img, script, link, iframe').each((i, el) => {
                const src = $(el).attr('src');
                const href = $(el).attr('href'); // for link tags
                
                if (src) $(el).attr('src', rewriteUrl(src, targetUrl));
                if (href && el.tagName === 'link') $(el).attr('href', rewriteUrl(href, targetUrl));
            });

            // Set base tag just in case, though rewriting is better
            // $('head').prepend(`<base href="${targetUrl}">`); 

            res.set('Content-Type', 'text/html');
            res.send($.html());
        } else {
            // For non-HTML content (images, css, js), just pipe it through
            res.set('Content-Type', contentType);
            res.send(response.data);
        }

    } catch (error) {
        console.error('Proxy Error:', error.message);
        res.status(500).send(`Error fetching content: ${error.message}`);
    }
});

app.listen(PORT, () => {
    console.log(`Privacy Proxy running at http://localhost:${PORT}`);
});
