// WEB SEARCH capability - offline tests.
//
// Every test uses an INJECTED fetch that serves a fixture captured from the real
// endpoints (DuckDuckGo HTML, DuckDuckGo Lite, Bing). No network is used: the
// "no network" test replaces globalThis.fetch with a trap to prove the module
// never reaches the network when deps.fetch is provided.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { search } from '../src/capabilities/web-search.mjs';

// Real-shaped fixtures: three DuckDuckGo HTML result blocks, captured from
// html.duckduckgo.com/html/?q=what%20does%20a%20blue%20ball%20look%20like.
const DDG_HTML_FIXTURE = "<div class=\"result results_links results_links_deep web-result \">\n                  <div class=\"links_main links_deep result__body\"> <!-- This is the visible part -->\n                    \n                      <h2 class=\"result__title\">\n                        <a rel=\"nofollow\" class=\"result__a\" href=\"//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.webmd.com%2Fsex%2Fblue%2Dballs&amp;rut=b401bc1032c03c39e7ba5d51aefa1efc0b2aab16dfe5477760bc35fd002038ea\">Blue Balls (Epididymal Hypertension): Causes and Treatment - WebMD</a>\n                      </h2>\n\n                    \n\n                    \n                      <div class=\"result__extras\">\n                        <div class=\"result__extras__url\">\n                          <span class=\"result__icon\">\n                            <a rel=\"nofollow\" href=\"//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.webmd.com%2Fsex%2Fblue%2Dballs&amp;rut=b401bc1032c03c39e7ba5d51aefa1efc0b2aab16dfe5477760bc35fd002038ea\">\n                              <img class=\"result__icon__img\" width=\"16\" height=\"16\" alt=\"\" src=\"//external-content.duckduckgo.com/ip3/www.webmd.com.ico\" name=\"i15\" />\n                            </a>\n                          </span>\n                          <a class=\"result__url\" href=\"//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.webmd.com%2Fsex%2Fblue%2Dballs&amp;rut=b401bc1032c03c39e7ba5d51aefa1efc0b2aab16dfe5477760bc35fd002038ea\">\n                            www.webmd.com/sex/blue-balls\n                          </a>\n                          \n                        </div>\n                      </div>\n                    \n\n                    \n                      \n                        <a class=\"result__snippet\" href=\"//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.webmd.com%2Fsex%2Fblue%2Dballs&amp;rut=b401bc1032c03c39e7ba5d51aefa1efc0b2aab16dfe5477760bc35fd002038ea\"><b>Blue</b> <b>balls</b>, or epididymal hypertension, can cause discomfort or pain in the testicles. Learn what causes it, how serious it is, and how to get relief.</a>\n                      \n                    \n\n                    <div class=\"clear\"></div>\n                  </div>\n                </div>\n              \n            \n              \n                <div class=\"result results_links results_links_deep web-result \">\n                  <div class=\"links_main links_deep result__body\"> <!-- This is the visible part -->\n                    \n                      <h2 class=\"result__title\">\n                        <a rel=\"nofollow\" class=\"result__a\" href=\"//duckduckgo.com/l/?uddg=https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FEpididymal_hypertension&amp;rut=5d2297bdb43b779c5aeb6112c78a9e1e249cd91a7bc3610297462e71478cec6e\">Epididymal hypertension - Wikipedia</a>\n                      </h2>\n\n                    \n\n                    \n                      <div class=\"result__extras\">\n                        <div class=\"result__extras__url\">\n                          <span class=\"result__icon\">\n                            <a rel=\"nofollow\" href=\"//duckduckgo.com/l/?uddg=https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FEpididymal_hypertension&amp;rut=5d2297bdb43b779c5aeb6112c78a9e1e249cd91a7bc3610297462e71478cec6e\">\n                              <img class=\"result__icon__img\" width=\"16\" height=\"16\" alt=\"\" src=\"//external-content.duckduckgo.com/ip3/en.wikipedia.org.ico\" name=\"i15\" />\n                            </a>\n                          </span>\n                          <a class=\"result__url\" href=\"//duckduckgo.com/l/?uddg=https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FEpididymal_hypertension&amp;rut=5d2297bdb43b779c5aeb6112c78a9e1e249cd91a7bc3610297462e71478cec6e\">\n                            en.wikipedia.org/wiki/Epididymal_hypertension\n                          </a>\n                          \n                        </div>\n                      </div>\n                    \n\n                    \n                      \n                        <a class=\"result__snippet\" href=\"//duckduckgo.com/l/?uddg=https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FEpididymal_hypertension&amp;rut=5d2297bdb43b779c5aeb6112c78a9e1e249cd91a7bc3610297462e71478cec6e\">Epididymal hypertension (EH), informally referred to as <b>blue</b> <b>balls</b> for males or <b>blue</b> vulva for females, is a harmless but uncomfortable sensation in the genital regions during a prolonged state of sexual arousal. [2][3][4] It usually resolves within hours unless relieved through an orgasm.</a>\n                      \n                    \n\n                    <div class=\"clear\"></div>\n                  </div>\n                </div>\n              \n            \n              \n                <div class=\"result results_links results_links_deep web-result \">\n                  <div class=\"links_main links_deep result__body\"> <!-- This is the visible part -->\n                    \n                      <h2 class=\"result__title\">\n                        <a rel=\"nofollow\" class=\"result__a\" href=\"//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.verywellhealth.com%2Funderstanding%2Dblue%2Dballs%2D1298225&amp;rut=509b1d9ea20983ab235a5d757c6896e76adfeb848cec4513b282f164139c875a\">Blue Balls (Epididymal Hypertension) Causes and Relief</a>\n                      </h2>\n\n                    \n\n                    \n                      <div class=\"result__extras\">\n                        <div class=\"result__extras__url\">\n                          <span class=\"result__icon\">\n                            <a rel=\"nofollow\" href=\"//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.verywellhealth.com%2Funderstanding%2Dblue%2Dballs%2D1298225&amp;rut=509b1d9ea20983ab235a5d757c6896e76adfeb848cec4513b282f164139c875a\">\n                              <img class=\"result__icon__img\" width=\"16\" height=\"16\" alt=\"\" src=\"//external-content.duckduckgo.com/ip3/www.verywellhealth.com.ico\" name=\"i15\" />\n                            </a>\n                          </span>\n                          <a class=\"result__url\" href=\"//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.verywellhealth.com%2Funderstanding%2Dblue%2Dballs%2D1298225&amp;rut=509b1d9ea20983ab235a5d757c6896e76adfeb848cec4513b282f164139c875a\">\n                            www.verywellhealth.com/understanding-blue-balls-1298225\n                          </a>\n                          \n                        </div>\n                      </div>\n                    \n\n                    \n                      \n                        <a class=\"result__snippet\" href=\"//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.verywellhealth.com%2Funderstanding%2Dblue%2Dballs%2D1298225&amp;rut=509b1d9ea20983ab235a5d757c6896e76adfeb848cec4513b282f164139c875a\">Epididymal hypertension, often called <b>blue</b> <b>balls</b>, causes temporary testicular pain. Find out effective relief methods from exercise to painkillers.</a>\n                      \n                    \n\n                    <div class=\"clear\"></div>\n                  </div>\n                </div>\n              \n            \n              \n                ";

// The same first block duplicated, to prove duplicates are dropped.
const DDG_HTML_DUP_FIXTURE = "<div class=\"result results_links results_links_deep web-result \">\n                  <div class=\"links_main links_deep result__body\"> <!-- This is the visible part -->\n                    \n                      <h2 class=\"result__title\">\n                        <a rel=\"nofollow\" class=\"result__a\" href=\"//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.webmd.com%2Fsex%2Fblue%2Dballs&amp;rut=b401bc1032c03c39e7ba5d51aefa1efc0b2aab16dfe5477760bc35fd002038ea\">Blue Balls (Epididymal Hypertension): Causes and Treatment - WebMD</a>\n                      </h2>\n\n                    \n\n                    \n                      <div class=\"result__extras\">\n                        <div class=\"result__extras__url\">\n                          <span class=\"result__icon\">\n                            <a rel=\"nofollow\" href=\"//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.webmd.com%2Fsex%2Fblue%2Dballs&amp;rut=b401bc1032c03c39e7ba5d51aefa1efc0b2aab16dfe5477760bc35fd002038ea\">\n                              <img class=\"result__icon__img\" width=\"16\" height=\"16\" alt=\"\" src=\"//external-content.duckduckgo.com/ip3/www.webmd.com.ico\" name=\"i15\" />\n                            </a>\n                          </span>\n                          <a class=\"result__url\" href=\"//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.webmd.com%2Fsex%2Fblue%2Dballs&amp;rut=b401bc1032c03c39e7ba5d51aefa1efc0b2aab16dfe5477760bc35fd002038ea\">\n                            www.webmd.com/sex/blue-balls\n                          </a>\n                          \n                        </div>\n                      </div>\n                    \n\n                    \n                      \n                        <a class=\"result__snippet\" href=\"//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.webmd.com%2Fsex%2Fblue%2Dballs&amp;rut=b401bc1032c03c39e7ba5d51aefa1efc0b2aab16dfe5477760bc35fd002038ea\"><b>Blue</b> <b>balls</b>, or epididymal hypertension, can cause discomfort or pain in the testicles. Learn what causes it, how serious it is, and how to get relief.</a>\n                      \n                    \n\n                    <div class=\"clear\"></div>\n                  </div>\n                </div>\n              \n            \n              \n                <div class=\"result results_links results_links_deep web-result \">\n                  <div class=\"links_main links_deep result__body\"> <!-- This is the visible part -->\n                    \n                      <h2 class=\"result__title\">\n                        <a rel=\"nofollow\" class=\"result__a\" href=\"//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.webmd.com%2Fsex%2Fblue%2Dballs&amp;rut=b401bc1032c03c39e7ba5d51aefa1efc0b2aab16dfe5477760bc35fd002038ea\">Blue Balls (Epididymal Hypertension): Causes and Treatment - WebMD</a>\n                      </h2>\n\n                    \n\n                    \n                      <div class=\"result__extras\">\n                        <div class=\"result__extras__url\">\n                          <span class=\"result__icon\">\n                            <a rel=\"nofollow\" href=\"//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.webmd.com%2Fsex%2Fblue%2Dballs&amp;rut=b401bc1032c03c39e7ba5d51aefa1efc0b2aab16dfe5477760bc35fd002038ea\">\n                              <img class=\"result__icon__img\" width=\"16\" height=\"16\" alt=\"\" src=\"//external-content.duckduckgo.com/ip3/www.webmd.com.ico\" name=\"i15\" />\n                            </a>\n                          </span>\n                          <a class=\"result__url\" href=\"//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.webmd.com%2Fsex%2Fblue%2Dballs&amp;rut=b401bc1032c03c39e7ba5d51aefa1efc0b2aab16dfe5477760bc35fd002038ea\">\n                            www.webmd.com/sex/blue-balls\n                          </a>\n                          \n                        </div>\n                      </div>\n                    \n\n                    \n                      \n                        <a class=\"result__snippet\" href=\"//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.webmd.com%2Fsex%2Fblue%2Dballs&amp;rut=b401bc1032c03c39e7ba5d51aefa1efc0b2aab16dfe5477760bc35fd002038ea\"><b>Blue</b> <b>balls</b>, or epididymal hypertension, can cause discomfort or pain in the testicles. Learn what causes it, how serious it is, and how to get relief.</a>\n                      \n                    \n\n                    <div class=\"clear\"></div>\n                  </div>\n                </div>\n              \n            \n              \n                <div class=\"result results_links results_links_deep web-result \">\n                  <div class=\"links_main links_deep result__body\"> <!-- This is the visible part -->\n                    \n                      <h2 class=\"result__title\">\n                        <a rel=\"nofollow\" class=\"result__a\" href=\"//duckduckgo.com/l/?uddg=https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FEpididymal_hypertension&amp;rut=5d2297bdb43b779c5aeb6112c78a9e1e249cd91a7bc3610297462e71478cec6e\">Epididymal hypertension - Wikipedia</a>\n                      </h2>\n\n                    \n\n                    \n                      <div class=\"result__extras\">\n                        <div class=\"result__extras__url\">\n                          <span class=\"result__icon\">\n                            <a rel=\"nofollow\" href=\"//duckduckgo.com/l/?uddg=https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FEpididymal_hypertension&amp;rut=5d2297bdb43b779c5aeb6112c78a9e1e249cd91a7bc3610297462e71478cec6e\">\n                              <img class=\"result__icon__img\" width=\"16\" height=\"16\" alt=\"\" src=\"//external-content.duckduckgo.com/ip3/en.wikipedia.org.ico\" name=\"i15\" />\n                            </a>\n                          </span>\n                          <a class=\"result__url\" href=\"//duckduckgo.com/l/?uddg=https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FEpididymal_hypertension&amp;rut=5d2297bdb43b779c5aeb6112c78a9e1e249cd91a7bc3610297462e71478cec6e\">\n                            en.wikipedia.org/wiki/Epididymal_hypertension\n                          </a>\n                          \n                        </div>\n                      </div>\n                    \n\n                    \n                      \n                        <a class=\"result__snippet\" href=\"//duckduckgo.com/l/?uddg=https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FEpididymal_hypertension&amp;rut=5d2297bdb43b779c5aeb6112c78a9e1e249cd91a7bc3610297462e71478cec6e\">Epididymal hypertension (EH), informally referred to as <b>blue</b> <b>balls</b> for males or <b>blue</b> vulva for females, is a harmless but uncomfortable sensation in the genital regions during a prolonged state of sexual arousal. [2][3][4] It usually resolves within hours unless relieved through an orgasm.</a>\n                      \n                    \n\n                    <div class=\"clear\"></div>\n                  </div>\n                </div>\n              \n            \n              \n                ";

// Two DuckDuckGo Lite results, captured from lite.duckduckgo.com/lite/.
const DDG_LITE_FIXTURE = "          \n                    1.&nbsp;\n                  \n                </td>\n                <td>\n                  <a rel=\"nofollow\" href=\"//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.webmd.com%2Fsex%2Fblue%2Dballs&amp;rut=b401bc1032c03c39e7ba5d51aefa1efc0b2aab16dfe5477760bc35fd002038ea\" class='result-link'>Blue Balls (Epididymal Hypertension): Causes and Treatment - WebMD</a>\n                </td>\n                \n            </tr>\n\n            \n              \n                <!-- Only show abstract separately if there's a click URL (not EOF) -->\n                <tr>\n                  <td>&nbsp;&nbsp;&nbsp;</td>\n                  <td class='result-snippet'>\n                    <b>Blue</b> <b>balls</b>, or epididymal hypertension, can cause discomfort or pain in the testicles. Learn what causes it, how serious it is, and how to get relief.\n                  </td>\n                </tr>\n              \n            \n\n            \n              <tr>\n                <td>&nbsp;&nbsp;&nbsp;</td>\n                <td>\n                  <span class='link-text'>www.webmd.com/sex/blue-balls</span>\n                  \n                </td>\n              </tr>\n            \n\n            <tr>\n              <td>&nbsp;</td>\n              <td>&nbsp;</td>\n            </tr>\n\n        \n      \n        \n            <tr>\n              \n                <td valign=\"top\">\n                  \n                    2.&nbsp;\n                  \n                </td>\n                <td>\n                  <a rel=\"nofollow\" href=\"//duckduckgo.com/l/?uddg=https%3A%2F%2Fen.wikipedia.org%2Fwiki%2FEpididymal_hypertension&amp;rut=5d2297bdb43b779c5aeb6112c78a9e1e249cd91a7bc3610297462e71478cec6e\" class='result-link'>Epididymal hypertension - Wikipedia</a>\n                </td>\n                \n            </tr>\n\n            \n              \n                <!-- Only show abstract separately if there's a click URL (not EOF) -->\n                <tr>\n                  <td>&nbsp;&nbsp;&nbsp;</td>\n                  <td class='result-snippet'>\n                    Epididymal hypertension (EH), informally referred to as <b>blue</b> <b>balls</b> for males or <b>blue</b> vulva for females, is a harmless but uncomfortable sensation in the genital regions during a prolonged state of sexual arousal. [2][3][4] It usually resolves within hours unless relieved through an orgasm.\n                  </td>\n                </tr>\n              \n            \n\n            \n              <tr>\n                <td>&nbsp;&nbsp;&nbsp;</td>\n                <td>\n                  <span class='link-text'>en.wikipedia.org/wiki/Epididymal_hypertension</span>\n                  \n                </td>\n              </tr>\n            \n\n            <tr>\n              <td>&nbsp;</td>\n              <td>&nbsp;</td>\n            </tr>\n\n        \n      \n        \n            <tr>\n              \n                <td valign=\"top\">\n                  \n                    3.&nbsp;\n                  \n                </td>\n                <t";

// Two Bing organic results, captured from www.bing.com/search.
const BING_FIXTURE = "<li class=\"b_algo\" data-id iid=SERP.5340><link rel=\"stylesheet\" href=\"https://r.bing.com/rp/dxJh3uQNF6OSyPrrco1zMu8ylYg.br.css\" type=\"text/css\"/><link rel=\"stylesheet\" href=\"https://r.bing.com/rp/S9K9g2OE3N-Zp0Hhvns0XlZSOjQ.br.css\" type=\"text/css\"/><link rel=\"stylesheet\" href=\"https://r.bing.com/rp/hrEhRre_X59zxtIDq45dRfP5VoQ.br.css\" type=\"text/css\"/><link rel=\"stylesheet\" href=\"https://r.bing.com/rp/yy211Pbt4dUG22W0EFyFouQBfOg.br.css\" type=\"text/css\"/><link rel=\"stylesheet\" href=\"https://r.bing.com/rp/sqzkIpDNi-CV5uSs-p0fy4naRvw.br.css\" type=\"text/css\"/><link rel=\"stylesheet\" href=\"https://r.bing.com/rp/pKksw2Dab5Xc1Qt2bR9QAQdWJI4.br.css\" type=\"text/css\"/><link rel=\"stylesheet\" href=\"https://r.bing.com/rp/boUq9ILlygwG3xnCu7TOhIDK0eI.br.css\" type=\"text/css\"/><link rel=\"stylesheet\" href=\"https://r.bing.com/rp/GeKah_-IxyttVGD5ZZcNT1PPbjs.br.css\" type=\"text/css\"/><link rel=\"stylesheet\" href=\"https://r.bing.com/rp/3rJL9nL94l8EWKSraX6wzg2vNrE.br.css\" type=\"text/css\"/><link rel=\"stylesheet\" href=\"https://r.bing.com/rp/yz_zK5AvGJzpKM42Z6xB-PcfPtg.br.css\" type=\"text/css\"/><link rel=\"stylesheet\" href=\"https://r.bing.com/rp/XTjgT5Gy28McHlHoMmEk9VRcyXA.br.css\" type=\"text/css\"/><link rel=\"stylesheet\" href=\"https://r.bing.com/rp/oI5RhkwetxuVgfOww-Nc0yTFfkU.br.css\" type=\"text/css\"/><link rel=\"stylesheet\" href=\"https://r.bing.com/rp/CJDOQd0CbNr58du2OkEhcwbbNuI.br.css\" type=\"text/css\"/><link rel=\"stylesheet\" href=\"https://r.bing.com/rp/gQ1jxIQABGnYmoqYi1itol2s4Nc.br.css\" type=\"text/css\"/><link rel=\"stylesheet\" href=\"https://r.bing.com/rp/Q8GBoPEQ37Z7Ew0xdtOHa6MegyQ.br.css\" type=\"text/css\"/><link rel=\"stylesheet\" href=\"https://r.bing.com/rp/g8RFvmgwpBLY15PHz6aDHrBdIok.br.css\" type=\"text/css\"/><link rel=\"stylesheet\" href=\"https://r.bing.com/rp/GwvTDzr-_7Ipq8Y_s09cnrmtIeY.br.css\" type=\"text/css\"/><link rel=\"stylesheet\" href=\"https://r.bing.com/rp/IlGx5JyQLSR5amBY1qzAWL3z-LI.br.css\" type=\"text/css\"/><link rel=\"stylesheet\" href=\"https://r.bing.com/rp/8dr2UQjkNvRCwK-Esu1a2ziT2ZA.br.css\" type=\"text/css\"/><link rel=\"stylesheet\" href=\"https://r.bing.com/rp/w0Tu2mqANHINqE3QvCYzccTgCC8.br.css\" type=\"text/css\"/><div class=\"b_tpcn\"><a class=\"tilk\" aria-label=\"biologyinsights.com\" RedirectUrl=\"\" tabindex=\"-1\" target=\"_blank\" href=\"https://www.bing.com/ck/a?!&amp;&amp;p=95e3e84d18866e6835f5149881be1b560a781249855a04ab9d7c4aed52e6f6a9JmltdHM9MTc5ODA3MDQwMA&amp;ptn=3&amp;ver=2&amp;hsh=4&amp;fclid=2e372a1b-6ffa-6b02-31f3-32226eac6a0e&amp;u=a1aHR0cHM6Ly9iaW9sb2d5aW5zaWdodHMuY29tL3doYXQtZG9lcy1ibHVlLWJhbGxzLWxvb2stbGlrZS1zaWducy1hbmQtcmVsaWVmLw&amp;ntb=1\" h=\"ID=SERP,5128.1\"><div class=\"tpic\"><div class=\"wr_fav\" data-priority=\"2\"><div class=\"cico siteicon\" style=\"width:32px;height:32px;\"><div class=\"rms_iac\" style=\"height:32px;line-height:32px;width:32px;\" data-height=\"32\" data-width=\"32\" data-alt=\"Global web icon\" data-class=\"rms_img\" data-src=\"https://th.bing.com/th/id/ODLS.A2450BEC-5595-40BA-9F13-D9EC6AB74B9F?w=32&amp;h=32&amp;qlt=90&amp;pcl=fffffa&amp;o=6&amp;pid=1.2\"></div></div></div></div><div class=\"tptxt\"><div class=\"tptt\">biologyinsights.com</div><div class=\"tpmeta\"><div class=\"b_attribution\" tabindex=\"-1\"><cite>https://biologyinsights.com › what-does-blue-balls-look-like-signs-and-relief</cite></div></div></div></a></div><h2><a target=\"_blank\" href=\"https://www.bing.com/ck/a?!&amp;&amp;p=95e3e84d18866e6835f5149881be1b560a781249855a04ab9d7c4aed52e6f6a9JmltdHM9MTc5ODA3MDQwMA&amp;ptn=3&amp;ver=2&amp;hsh=4&amp;fclid=2e372a1b-6ffa-6b02-31f3-32226eac6a0e&amp;u=a1aHR0cHM6Ly9iaW9sb2d5aW5zaWdodHMuY29tL3doYXQtZG9lcy1ibHVlLWJhbGxzLWxvb2stbGlrZS1zaWducy1hbmQtcmVsaWVmLw&amp;ntb=1\" h=\"ID=SERP,5128.2\"><strong>What Does Blue Balls Look Like</strong>? Signs and Relief</a></h2><div class=\"b_caption\"><p class=\"b_lineclamp2\" data-rslinkclamp-iid=\"\"><span class=\"news_dt\">Oct 3, 2026</span>&nbsp;&#0183;&#32;Learn what blue balls actually looks like, why it happens, how long it lasts, and simple ways to find relief — plus signs it …</p></div><div elementtiming=frp.MiddleOfPage aria-hidden=\"true\" style=\"pointer-events:none;margin-top:-1px;height:1px;width:1px;font-size:1px;position:absolute;top:0;right:0;\" tabindex=\"-1\"> &nbsp; </div></li><li class=\"b_algo\" data-id iid=SERP.5341><div class=\"b_tpcn\"><a class=\"tilk\" aria-label=\"webmd.com\" RedirectUrl=\"\" tabindex=\"-1\" target=\"_blank\" href=\"https://www.bing.com/ck/a?!&amp;&amp;p=4376905565744d08d06a90baa1c306f748aa2a1a820c3627bd8282bc5b810883JmltdHM9MTc5ODA3MDQwMA&amp;ptn=3&amp;ver=2&amp;hsh=4&amp;fclid=2e372a1b-6ffa-6b02-31f3-32226eac6a0e&amp;u=a1aHR0cHM6Ly93d3cud2VibWQuY29tL3NleC9ibHVlLWJhbGxz&amp;ntb=1\" h=\"ID=SERP,5145.1\"><div class=\"tpic\"><div class=\"wr_fav\" data-priority=\"2\"><div class=\"cico siteicon\" style=\"width:32px;height:32px;\"><div class=\"rms_iac\" style=\"height:32px;line-height:32px;width:32px;\" data-height=\"32\" data-width=\"32\" data-alt=\"Global web icon\" data-class=\"rms_img\" data-src=\"https://th.bing.com/th/id/ODLS.A2450BEC-5595-40BA-9F13-D9EC6AB74B9F?w=32&amp;h=32&amp;qlt=91&amp;pcl=fffffa&amp;o=6&amp;pid=1.2\"></div></div></div></div><div class=\"tptxt\"><div class=\"tptt\">webmd.com</div><div class=\"tpmeta\"><div class=\"b_attribution\" tabindex=\"-1\"><cite>https://www.webmd.com › sex › blue-balls</cite></div></div></div></a></div><h2><a target=\"_blank\" href=\"https://www.bing.com/ck/a?!&amp;&amp;p=4376905565744d08d06a90baa1c306f748aa2a1a820c3627bd8282bc5b810883JmltdHM9MTc5ODA3MDQwMA&amp;ptn=3&amp;ver=2&amp;hsh=4&amp;fclid=2e372a1b-6ffa-6b02-31f3-32226eac6a0e&amp;u=a1aHR0cHM6Ly93d3cud2VibWQuY29tL3NleC9ibHVlLWJhbGxz&amp;ntb=1\" h=\"ID=SERP,5145.2\"><strong>Blue Balls</strong> (Epididymal Hypertension): Causes and Treatment - <strong>WebMD</strong></a></h2><div class=\"b_caption\"><p class=\"b_lineclamp2\" data-rslinkclamp-iid=\"\"><span class=\"news_dt\">Jul 2, 2026</span>&nbsp;&#0183;&#32;Blue balls, or epididymal hypertension, can cause discomfort or pain in the testicles. Learn what causes it, how serious …</p></div></li>";

function htmlResponse(html, status = 200) {
  return new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8' } });
}

// A fixture-backed fetch: records every call, never touches the network.
function fixtureFetch(html, { status = 200, record } = {}) {
  return async (url, init) => {
    if (record) record.push({ url: String(url), init });
    return htmlResponse(html, status);
  };
}

test('parses DuckDuckGo HTML results and resolves uddg redirect links to the real target URL', async () => {
  const calls = [];
  const query = 'what does a blue ball look like';
  const res = await search({ query }, { fetch: fixtureFetch(DDG_HTML_FIXTURE, { record: calls }) });

  assert.equal(res.ok, true);
  assert.equal(res.query, query);
  assert.equal(res.engine, 'ddg');
  assert.equal(res.status, 200);
  assert.equal(res.count, 3);
  assert.equal(res.results.length, 3);
  assert.equal(typeof res.note, 'string');
  assert.ok(res.note.length > 0);
  assert.equal(typeof res.fetched_url, 'string');
  assert.ok(res.fetched_url.startsWith('https://html.duckduckgo.com/html/?q='));

  // The first result's href in the fixture is a //duckduckgo.com/l/?uddg=...
  // redirect; the returned URL must be the decoded target.
  assert.equal(res.results[0].title, 'Blue Balls (Epididymal Hypertension): Causes and Treatment - WebMD');
  assert.equal(res.results[0].url, 'https://www.webmd.com/sex/blue-balls');
  assert.match(res.results[0].snippet, /^Blue balls, or epididymal hypertension/);
  assert.ok(!res.results[0].snippet.includes('<b>'), 'inline markup is stripped from the snippet');

  assert.equal(res.results[1].title, 'Epididymal hypertension - Wikipedia');
  assert.equal(res.results[1].url, 'https://en.wikipedia.org/wiki/Epididymal_hypertension');
  assert.equal(res.results[2].url, 'https://www.verywellhealth.com/understanding-blue-balls-1298225');

  for (const r of res.results) {
    assert.match(r.url, /^https:\/\//);
    assert.ok(!/duckduckgo\.com/.test(r.url), 'no redirect URL survives resolution');
    assert.ok(!/uddg=/.test(r.url), 'no encoded redirect survives resolution');
    assert.ok(typeof r.title === 'string' && r.title.length > 0);
    assert.ok(typeof r.snippet === 'string' && r.snippet.length > 0);
  }

  // The request shape: the keyless HTML endpoint, browser-like UA, redirect follow.
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://html.duckduckgo.com/html/?q=' + encodeURIComponent(query));
  assert.equal(calls[0].init.redirect, 'follow');
  assert.match(calls[0].init.headers['user-agent'], /^Mozilla\/5\.0/);
});

test('an empty or non-string query is refused with INVALID_QUERY and no fetch is made', async () => {
  let called = 0;
  const fetchTrap = async () => {
    called += 1;
    return htmlResponse(DDG_HTML_FIXTURE);
  };
  for (const query of ['', '   ', null, undefined, 42, {}, []]) {
    const res = await search({ query }, { fetch: fetchTrap });
    assert.equal(res.ok, false, 'query ' + JSON.stringify(query) + ' must be refused');
    assert.equal(res.error, 'INVALID_QUERY');
    assert.equal(typeof res.detail, 'string');
    assert.ok(res.detail.length > 0);
    assert.equal(res.results, undefined, 'a refused query never returns results');
  }
  assert.equal(called, 0, 'no endpoint is contacted for an invalid query');
});

test('a thrown fetch is reported honestly as WEB_SEARCH_UNAVAILABLE, never a fabricated result', async () => {
  let called = 0;
  const fetchFails = async () => {
    called += 1;
    throw new Error('getaddrinfo ENOTFOUND html.duckduckgo.com');
  };
  const res = await search({ query: 'blue ball' }, { fetch: fetchFails });
  assert.equal(res.ok, false);
  assert.equal(res.error, 'WEB_SEARCH_UNAVAILABLE');
  assert.match(res.detail, /ENOTFOUND/);
  assert.equal(res.results, undefined);
  assert.equal(called, 3, 'every fallback endpoint was tried once before giving up');
});

test('a fetched page with no results returns WEB_SEARCH_NO_RESULTS', async () => {
  const empty = '<html><head><title>Search</title></head><body><div class="results">No results found for that.</div></body></html>';
  const res = await search({ query: 'zzzz-no-such-thing' }, { fetch: fixtureFetch(empty) });
  assert.equal(res.ok, false);
  assert.equal(res.error, 'WEB_SEARCH_NO_RESULTS');
  assert.equal(res.status, 200);
  assert.equal(typeof res.fetched_url, 'string');
  assert.ok(res.fetched_url.startsWith('https://'));
  assert.equal(typeof res.detail, 'string');
  assert.ok(res.detail.length > 0);
  assert.equal(res.results, undefined);
});

test('maxResults is respected and duplicate results are dropped', async () => {
  const two = await search({ query: 'blue ball', maxResults: 2 }, { fetch: fixtureFetch(DDG_HTML_DUP_FIXTURE) });
  assert.equal(two.ok, true);
  assert.equal(two.count, 2);
  assert.equal(two.results.length, 2);
  assert.deepEqual(two.results.map((r) => r.url), [
    'https://www.webmd.com/sex/blue-balls',
    'https://en.wikipedia.org/wiki/Epididymal_hypertension',
  ]);

  const one = await search({ query: 'blue ball', maxResults: 1 }, { fetch: fixtureFetch(DDG_HTML_FIXTURE) });
  assert.equal(one.ok, true);
  assert.equal(one.count, 1);
  assert.equal(one.results.length, 1);
  assert.equal(one.results[0].url, 'https://www.webmd.com/sex/blue-balls');

  // The duplicate fixture holds block 1 twice plus block 2: at the default
  // maxResults the duplicate collapses, so three blocks yield two results.
  const deduped = await search({ query: 'blue ball' }, { fetch: fixtureFetch(DDG_HTML_DUP_FIXTURE) });
  assert.equal(deduped.ok, true);
  assert.equal(deduped.count, 2);
  assert.equal(new Set(deduped.results.map((r) => r.url)).size, 2);
});

test('the fixture path never uses the network: globalThis.fetch is never called', async () => {
  const originalFetch = globalThis.fetch;
  let trapCalls = 0;
  globalThis.fetch = async () => {
    trapCalls += 1;
    throw new Error('NETWORK_WAS_USED');
  };
  try {
    const res = await search({ query: 'what does a blue ball look like' }, { fetch: fixtureFetch(DDG_HTML_FIXTURE) });
    assert.equal(res.ok, true);
    assert.equal(res.count, 3);
    assert.equal(trapCalls, 0, 'global fetch must not be touched when deps.fetch is injected');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('falls back from a refused primary endpoint to DuckDuckGo Lite and reports the engine that answered', async () => {
  const seen = [];
  const routed = async (url) => {
    seen.push(String(url));
    if (String(url).startsWith('https://html.duckduckgo.com/')) return new Response('', { status: 503 });
    return htmlResponse(DDG_LITE_FIXTURE);
  };
  const res = await search({ query: 'blue ball' }, { fetch: routed });
  assert.equal(res.ok, true);
  assert.equal(res.engine, 'ddg-lite');
  assert.equal(res.status, 200);
  assert.equal(res.count, 2);
  assert.match(res.note, /ddg-lite/);
  assert.match(res.note, /HTTP_503/);
  assert.equal(seen.length, 2);
  assert.ok(seen[0].startsWith('https://html.duckduckgo.com/html/?q='));
  assert.ok(seen[1].startsWith('https://lite.duckduckgo.com/lite/?q='));
  assert.equal(res.results[0].url, 'https://www.webmd.com/sex/blue-balls');
  assert.equal(res.results[1].url, 'https://en.wikipedia.org/wiki/Epididymal_hypertension');
  assert.ok(res.results[0].snippet.length > 0);
});

test('Bing results resolve the ck/a redirect to the real target URL', async () => {
  const res = await search({ query: 'blue ball', engine: 'bing' }, { fetch: fixtureFetch(BING_FIXTURE) });
  assert.equal(res.ok, true);
  assert.equal(res.engine, 'bing');
  assert.equal(res.status, 200);
  assert.equal(res.count, 2);
  assert.equal(res.results[0].title, 'What Does Blue Balls Look Like? Signs and Relief');
  assert.equal(res.results[0].url, 'https://biologyinsights.com/what-does-blue-balls-look-like-signs-and-relief/');
  assert.equal(res.results[1].url, 'https://www.webmd.com/sex/blue-balls');
  for (const r of res.results) {
    assert.ok(!/bing\.com/.test(r.url), 'no Bing redirect URL survives resolution');
    assert.ok(r.snippet.length > 0);
  }
});
