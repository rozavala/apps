// @ts-check
const { test, expect } = require('@playwright/test');
const { injectMockProfile } = require('../helpers/utils');

const MAJOR_APPS = [
  'little-maestro.html',
  'math-galaxy.html',
  'chess-quest.html',
  'descubre-chile.html',
  'fe-explorador.html',
  'guitar-jam.html',
  'art-studio.html',
  'sports-arena.html',
  'move-quest.html',
  'lab-explorer.html',
  'world-explorer.html',
  'world-atlas.html',
  'story-explorer.html',
  'quest-adventure.html',
  'guess-quest.html',
  // Learn-by-doing apps
  'circuit-lab.html',
  'little-engineer.html',
  'mi-negocio.html',
  'euclid-workshop.html',
  'cocina-lab.html',
  'marinero.html',
  'naturaleza.html',
  'mensajes-secretos.html',
  'que-hora-es.html',
  'dictado.html',
  'calculo-rapido.html',
  'lector.html',
  'linea-del-tiempo.html',
  'misiones-mapa.html',
  'taller-maquinas.html',
  'seguro.html',
  'oido-ritmo.html',
  'arbol-familiar.html',
  'code-lab.html',
  'escritura.html',
  'logica.html',
  'examen.html',
  'type-quest.html',
  'huerto.html',
  'trivia-familiar.html',
  'memoriza.html',
  'sky-explorer.html'
];

test.describe('Major Apps Critical Path', () => {

  for (const app of MAJOR_APPS) {
    test(`Should load ${app} correctly`, async ({ page }) => {
      // Inject mock profile to bypass any lock screens
      await page.goto('/');
      await injectMockProfile(page);

      // Navigate to the app
      await page.goto(`/${app}`);

      // Basic checks: The page should have a body
      await expect(page.locator('body')).toBeVisible();

      // Ensure no generic "file not found" or "error" text is immediately visible
      // (Depends on exact server, but we can check the title isn't empty)
      const title = await page.title();
      expect(title.length).toBeGreaterThan(0);

      // Usually all apps have a back button or an app container. We check for a generic UI element
      // like a button or canvas or main container or app wrapper to prove rendering happened.
      const hasUiElement = await page.evaluate(() => {
        return document.querySelectorAll('button, canvas, .app-container, .screen, .app').length > 0;
      });
      expect(hasUiElement).toBeTruthy();
    });
  }

});
