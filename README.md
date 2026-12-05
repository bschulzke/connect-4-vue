# Connect-4 in Vue

Play Connect Four against a friend or an alpha-beta search AI. Built with Vue 3, TypeScript and Vite; the AI runs in a Web Worker.

## Project setup

Needs Node 22 (see `.nvmrc`).

```
npm install
```

### Develop with hot reload
```
npm run dev
```

### Build for production and preview the build
```
npm run build
npm run preview
```

The production build is served from `/connect-4-vue/`, as on GitHub Pages; `npm run preview` uses the same base path.

### Checks
```
npm run lint
npm run typecheck
npm test
```

`npm test` runs the unit tests and the characterization tests (`tests/characterization/`, see the README there). `npm run test:characterization` runs only the latter.

### GitHub Pages link
https://bschulzke.github.io/connect-4-vue/
