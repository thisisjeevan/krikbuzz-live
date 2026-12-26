import {api} from './api.ts'
import {migrate} from './db.ts'
import {tick} from './core.ts'
await migrate()
async function simulate(){
 try{await tick()}catch{console.error('Simulation retry')}
 setTimeout(simulate,125)
}
await simulate()
api().listen(Number(process.env.PORT||3000),process.env.HOST||'127.0.0.1')