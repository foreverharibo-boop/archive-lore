// SPDX-License-Identifier: AGPL-3.0-only
import { createSceneRequest, compileScene } from './chatcompile.js';
export async function compileMessageRange(start, end) {
    return compileScene(createSceneRequest(start, end));
}
