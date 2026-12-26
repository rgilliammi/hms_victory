import { Voyage } from './voyage.js'
import { height } from './ocean.js'
import { bones, SDV } from './ship.js'
export { REST } from './voyage.js'

export class Sim extends Voyage {
  constructor(ship) {
    super(ship, height, bones, SDV)
  }
}
