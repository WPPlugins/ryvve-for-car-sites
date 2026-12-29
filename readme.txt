=== Ryvve for Car Sites ===
Contributors: ryvve
Tags: tire size calculator, wheel offset, gear ratio, car calculator, automotive
Requires at least: 6.3
Tested up to: 7.1
Requires PHP: 7.4
Stable tag: 1.0.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Car calculators for shop, club and enthusiast sites: tire size, wheel offset and fitment, gear ratio, quarter mile, compression ratio.

== Description ==

Ryvve for Car Sites adds the calculators car people actually look for to your own site, so visitors stay on your page instead of leaving for a calculator somewhere else.

Five calculators, each added with a block or a shortcode:

* **Tire size comparison.** Compare two sizes: metric (245/40R18), LT and P-metric, or flotation (35x12.50R17), with or without the load and speed rating. Shows diameter, sidewall, ride height, revs per mile, true speed against the speedometer, odometer error, the 3% rule and a to-scale drawing.
* **Wheel offset and fitment.** Enter offset or backspacing. Add tire sizes to see where the sidewall ends up, not only the rim. Shows fender side and suspension side movement, track width, scrub radius change and spacer advice. Add your measured fender gap to see whether the new setup sits flush and what spacer gets it there.
* **Gear ratio and regear.** For bigger tires: what your gears now feel like, the ratio that brings back the stock feel, the closest common gear set and the next step shorter, RPM at cruise before and after, true speed, and crawl ratio with first gear and transfer case low range.
* **Quarter mile, 0-60 and horsepower.** From crank or wheel horsepower: quarter mile as a range (drag launch to street launch), trap speed, 0-60 and eighth mile, with an altitude correction for naturally aspirated engines. Or work back to horsepower from a time slip.
* **Compression ratio and displacement.** Bore, stroke, chamber, piston dish or dome, gasket and deck, in inches or millimetres. Add rod length and intake closing for the dynamic compression ratio.

Every calculator lists what it assumes and what it cannot see, so visitors know where to measure before they buy.

Built for wheel and tire shops, off-road and performance shops, engine builders, car clubs and car blogs.

= What it does not do =

* No account, no API key, no sign up.
* No tracking, no cookies and no calls to any outside server. The calculators run entirely in the visitor's browser from one small script file inside this plugin.
* No credit link unless you switch it on. The "by Ryvve" link is off by default.

= How to use it =

**Block:** add the "Ryvve Car Calculator" block and pick a calculator in the block settings.

**Shortcode:**

`[ryvve_calculator type="tire-size"]`
`[ryvve_calculator type="wheel-offset"]`
`[ryvve_calculator type="gear-ratio"]`
`[ryvve_calculator type="quarter-mile"]`
`[ryvve_calculator type="engine"]`

Optional attributes: `theme="light|dark|auto"`, `units="us|metric"`, `accent="#0a84ff"`, `title="no"`.

Site-wide defaults live under Settings, Ryvve for Car Sites.

= About Ryvve =

Ryvve is a free app for car people: meets, clubs, drives and your garage. More free tools are at https://www.ryvve.app/tools. A meet calendar and a "Find us on Ryvve" shop badge are planned for a later version of this plugin.

== External services ==

This plugin does not connect to any external service. The calculators run entirely in the visitor's browser from `assets/calculators.js`, which ships inside the plugin. Nothing is loaded from another server and no data about your site or your visitors is sent anywhere.

The only link to an outside site is the optional "by Ryvve" credit link, which is off by default. If you switch it on, each calculator shows a normal link to that calculator's page on ryvve.app. Nothing is sent unless a visitor clicks it. When they do, the link tells Ryvve which site the visitor came from (your site's domain name, as a utm_source tag in the link) so Ryvve can count visits from partner sites. No personal data is included.

The service behind that link is Ryvve (https://www.ryvve.app): terms of use https://www.ryvve.app/terms, privacy policy https://www.ryvve.app/privacy-policy.

The address `https://www.ryvve.app/embed/v1/calculators.js` that appears in a comment at the top of `assets/calculators.js` only documents the hosted copy for sites that do not use WordPress. The plugin never loads it.

== Installation ==

1. Install and activate the plugin.
2. Edit a page, add the "Ryvve Car Calculator" block and choose a calculator. Or paste a shortcode such as `[ryvve_calculator type="tire-size"]`.
3. Optional: set the default theme, units and accent colour under Settings, Ryvve for Car Sites.

== Frequently Asked Questions ==

= Does it slow my site down? =

The script loads only on pages that show a calculator, is deferred, and has no dependencies.

= Will it match my theme? =

The calculator uses your site's font, has light and dark themes, and takes an accent colour. Its styles are isolated, so your theme cannot break its layout and it cannot change your theme.

= Does it send any data anywhere? =

No. Nothing typed into a calculator leaves the visitor's browser, and the plugin makes no requests to Ryvve or anyone else.

= Is there a link back to Ryvve? =

Only if you turn it on in the settings. It is off by default.

= How accurate are the numbers? =

The tire, wheel, gear and engine maths is exact geometry, checked against published size charts, wheel catalogue offset and backspacing pairs and standard gear charts. Tire sizes are nominal and real tires vary by brand, and fitment still depends on the car: camber, suspension travel, bolt pattern, centre bore and brake size are not in a calculator, so measure and test fit before buying. Quarter mile figures use the published Hale and Huntington formulas and are shown as a range. The altitude correction follows NHRA's Denver factors. Drivetrain loss is a rule of thumb.

= Does it know my car? =

Not yet. You enter the sizes and ratios yourself, so it works for any vehicle. Nothing is looked up by make and model.

= Can I put more than one calculator on a page? =

Yes.

== Screenshots ==

1. Tire size comparison with the to-scale drawing and speedometer check.
2. Wheel offset and fitment with the flush check.
3. Gear ratio and regear for bigger tires.
4. The block in the editor.
5. Settings.

== Changelog ==

= 1.0.0 =
* First release: tire size, wheel offset, gear ratio, quarter mile and engine calculators.

== Upgrade Notice ==

= 1.0.0 =
First release.
