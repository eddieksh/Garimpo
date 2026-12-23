# Third-party notices: the reader of the Currency tab

The code of this folder is Garimpo's. These files, and how to go about it, come from two projects under the MIT license:

- **poe2-stash-tracker** by Payton ([turlockmike](https://github.com/turlockmike)): https://github.com/turlockmike/poe2-stash-tracker
- **Exiled-Exchange-2-stashvalue** by greesyB, whose reader began as a port of it: https://github.com/greesyB/Exiled-Exchange-2-stashvalue,
  as it was at `6c88b48e6702f85fee52ff73da7b3e070540cd45`. Its license is in `UPSTREAM-LICENSE`.

What comes from them:

- the idea: to find the tab by the frames of its cells, with what is inside left out, and to compare white shapes with those of the digits;
- `frames.json` (from poe2-stash-tracker's pictures of the frames) and `currency-layout.json` (the places of the cells);
- the "1080" part of `stack-digits.json`, learned by Exiled-Exchange-2-stashvalue from its own pictures;
- the public pictures that the "1440" part, `empty-templates.json` and the tests are made from. The pictures themselves aren't here.

## License of poe2-stash-tracker

```
MIT License

Copyright (c) 2026 Payton

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
