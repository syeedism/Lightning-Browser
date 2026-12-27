package acr.browser.lightning.reader

import org.json.JSONTokener

/**
 * JavaScript used by the Immersive Reader and Read Aloud features.
 *
 * Both scripts share a small heuristic that finds the element of the page that holds the most
 * paragraph text, which is usually the article body.
 */
object ReaderScripts {

    private const val FIND_ARTICLE = """
        function lbFindArticle() {
            var paragraphs = document.querySelectorAll('p, pre, blockquote');
            var scores = [];
            var nodes = [];
            function add(node, score) {
                if (!node || node === document.documentElement) return;
                var index = nodes.indexOf(node);
                if (index === -1) {
                    nodes.push(node);
                    scores.push(score);
                } else {
                    scores[index] += score;
                }
            }
            for (var i = 0; i < paragraphs.length; i++) {
                var p = paragraphs[i];
                var length = (p.innerText || '').trim().length;
                if (length < 40) continue;
                var links = p.querySelectorAll('a');
                var linkLength = 0;
                for (var j = 0; j < links.length; j++) {
                    linkLength += (links[j].innerText || '').length;
                }
                var score = length - linkLength;
                if (score <= 0) continue;
                add(p.parentElement, score);
                if (p.parentElement) add(p.parentElement.parentElement, score / 2);
            }
            var best = null;
            var bestScore = 0;
            for (var k = 0; k < nodes.length; k++) {
                if (scores[k] > bestScore) {
                    bestScore = scores[k];
                    best = nodes[k];
                }
            }
            var article = document.querySelector('article');
            if (article && (!best || article.contains(best))) {
                best = article;
            }
            return best || document.body;
        }
    """

    /**
     * Rewrites the current page into a clean, distraction free reading view. Returns "ok" when the
     * reader view was shown and "empty" when no readable content was found.
     */
    const val ENTER_READER: String = """
        (function () {
            'use strict';
            if (document.getElementById('lb-reader-root')) { return 'ok'; }
            $FIND_ARTICLE
            var source = lbFindArticle();
            if (!source || (source.innerText || '').trim().length < 200) { return 'empty'; }
            var title = document.title || '';
            var heading = document.querySelector('h1');
            if (heading && (heading.innerText || '').trim().length > 0) {
                title = heading.innerText.trim();
            }
            var content = source.cloneNode(true);
            var remove = content.querySelectorAll(
                'script, style, noscript, iframe, form, nav, aside, footer, header, button, input, select, textarea, svg, canvas, video, audio, object, embed, [role=navigation], [aria-hidden=true]'
            );
            for (var i = 0; i < remove.length; i++) {
                remove[i].parentNode.removeChild(remove[i]);
            }
            var all = content.querySelectorAll('*');
            for (var j = 0; j < all.length; j++) {
                var element = all[j];
                var keep = {};
                if (element.tagName === 'IMG') {
                    keep.src = element.currentSrc || element.getAttribute('src') || element.getAttribute('data-src');
                    keep.alt = element.getAttribute('alt');
                }
                if (element.tagName === 'A') {
                    keep.href = element.href;
                }
                while (element.attributes.length > 0) {
                    element.removeAttribute(element.attributes[0].name);
                }
                for (var name in keep) {
                    if (keep[name]) { element.setAttribute(name, keep[name]); }
                }
            }
            var style = document.createElement('style');
            style.textContent =
                ':root { color-scheme: light dark; }' +
                'html, body { margin: 0; padding: 0; background: #faf8f3; color: #1f1f1f; }' +
                '@media (prefers-color-scheme: dark) { html, body { background: #1b1b1d; color: #e6e6e6; } a { color: #8ab4f8; } }' +
                '#lb-reader-root { max-width: 720px; margin: 0 auto; padding: 24px 20px 64px; font-family: Georgia, "Times New Roman", serif; font-size: 20px; line-height: 1.65; word-wrap: break-word; }' +
                '#lb-reader-root h1.lb-title { font-family: sans-serif; font-size: 28px; line-height: 1.3; margin: 8px 0 4px; }' +
                '#lb-reader-root .lb-site { font-family: sans-serif; font-size: 14px; opacity: 0.7; margin-bottom: 24px; }' +
                '#lb-reader-root img { max-width: 100%; height: auto; display: block; margin: 16px auto; border-radius: 6px; }' +
                '#lb-reader-root pre { white-space: pre-wrap; font-size: 15px; }' +
                '#lb-reader-root blockquote { border-left: 4px solid #999; margin-left: 0; padding-left: 16px; opacity: 0.85; }' +
                '#lb-reader-exit { position: fixed; right: 16px; bottom: 16px; padding: 12px 18px; border: none; border-radius: 24px; font: 15px sans-serif; background: #3a5ccc; color: #fff; box-shadow: 0 2px 8px rgba(0,0,0,0.3); z-index: 2147483647; }';
            var root = document.createElement('div');
            root.id = 'lb-reader-root';
            var titleElement = document.createElement('h1');
            titleElement.className = 'lb-title';
            titleElement.textContent = title;
            var site = document.createElement('div');
            site.className = 'lb-site';
            site.textContent = location.hostname;
            root.appendChild(titleElement);
            root.appendChild(site);
            root.appendChild(content);
            var exit = document.createElement('button');
            exit.id = 'lb-reader-exit';
            exit.textContent = 'Exit reader';
            exit.onclick = function () { location.reload(); };
            var viewport = document.createElement('meta');
            viewport.name = 'viewport';
            viewport.content = 'width=device-width, initial-scale=1';
            var head = document.head || document.createElement('head');
            while (head.firstChild) { head.removeChild(head.firstChild); }
            head.appendChild(viewport);
            head.appendChild(style);
            var body = document.createElement('body');
            body.appendChild(root);
            body.appendChild(exit);
            document.documentElement.replaceChild(body, document.body);
            window.scrollTo(0, 0);
            return 'ok';
        }());
    """

    /**
     * Returns the readable text of the current page, as plain text.
     */
    const val READABLE_TEXT: String = """
        (function () {
            'use strict';
            var reader = document.getElementById('lb-reader-root');
            if (reader) { return reader.innerText; }
            $FIND_ARTICLE
            var source = lbFindArticle();
            var text = source ? (source.innerText || '') : '';
            if (text.trim().length < 200 && document.body) {
                text = document.body.innerText || '';
            }
            var heading = document.querySelector('h1');
            if (heading && text.indexOf(heading.innerText) === -1) {
                text = heading.innerText + '.\n' + text;
            }
            return text;
        }());
    """

    /**
     * Decodes the JSON encoded result of [android.webkit.WebView.evaluateJavascript] into a plain
     * string, or null if the script did not return a string.
     */
    fun decodeResult(result: String?): String? {
        if (result.isNullOrBlank()) return null
        return try {
            JSONTokener(result).nextValue() as? String
        } catch (exception: Exception) {
            null
        }
    }
}
