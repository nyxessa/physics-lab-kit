import {build} from 'esbuild'
import {writeFileSync} from 'node:fs'
import {buildPlayer,license,modules,shared,version} from './build-player.mjs'

const players={},inputs=new Set()
for(const model of Object.keys(modules)){
  const {html,files}=await buildPlayer(model)
  players[model]=html
  files.forEach(file=>inputs.add(file))
}
const cli=await build({...shared,entryPoints:['src/single/cli.mjs'],platform:'node',format:'esm',
  target:'node24',outfile:'.artifacts/kit.mjs',
  define:{__PLAYERS__:JSON.stringify(players),__VERSION__:JSON.stringify(version)},
  banner:{js:'/*! Physics Lab Kit '+version+'\n * Copyright (C) 2026 Nyxelith\n * SPDX-License-Identifier: AGPL-3.0-only\n * Source: https://github.com/Nyxessa/physics-lab-kit\n *\n * Includes physical-modelvis 80796391 (MIT):\n'+license+'*/'}})
Object.keys(cli.metafile.inputs).filter(file=>file!=='<define:__PLAYERS__>').forEach(file=>inputs.add(file))
writeFileSync(new URL('../.artifacts/kit-inputs.json',import.meta.url),JSON.stringify([...inputs].sort(),null,2)+'\n')
