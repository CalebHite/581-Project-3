/*
 * Name:         index.ts
 * Description:  Expo entry point. Registers the StyleView root component so the
 *               same App runs in Expo Go and in a native build.
 * Programmer:   Caleb Hite
 * Created:      2026-11-09
 * Revisions:    2026-12-13  Full prologue and inline comment.
 * Preconditions:  App.tsx is the default export.
 * Postconditions: The native or web host mounts <App /> as the root view.
 * Errors:       A failed registration surfaces as an Expo startup error.
 */
import { registerRootComponent } from 'expo';

import App from './App';

// Block: register "main" and set up the Expo Go or standalone environment.
registerRootComponent(App);
