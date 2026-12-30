# Third-party work used in Stargazer

| What | Where | Licence |
|---|---|---|
| [Astronomy Engine](https://github.com/cosinekitty/astronomy) by Don Cross | `js/vendor/astronomy.browser.min.js` | MIT (text at the top of the file) |
| Star, constellation and Milky Way data from [d3-celestial](https://github.com/ofrohn/d3-celestial) by Olaf Frohn, based on the Hipparcos catalogue (XHIP) | `js/data/sky-data.js` | BSD 3-Clause (below) |
| [Atkinson Hyperlegible](https://www.brailleinstitute.org/freefont) by the Braille Institute of America | `fonts/` | SIL Open Font License 1.1 (text in [fonts/OFL.txt](fonts/OFL.txt)) |
| Towns from [GeoNames](https://www.geonames.org/), through the `all-the-cities` package, with time zones from `city-timezones` | `js/data/towns.js` | CC BY 4.0 (GeoNames), MIT (packages) |
| Compass correction from the [World Magnetic Model 2025](https://www.ncei.noaa.gov/products/world-magnetic-model) by NOAA and the British Geological Survey, through the `geomagnetism` package | `js/data/north.js` | Public domain (model), Apache-2.0 (package, not included here) |
| Cloud forecast (only when switched on) by [Open-Meteo](https://open-meteo.com/) | fetched live | CC BY 4.0 |

Reference positions used in the tests come from NASA JPL Horizons. Positions of deep-space objects were checked with the NASA/IPAC Extragalactic Database (NED).

## d3-celestial licence

Copyright (c) 2015, Olaf Frohn
All rights reserved.

Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.

2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution.

3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this software without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.