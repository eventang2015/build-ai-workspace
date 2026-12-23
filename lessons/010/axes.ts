import assert from 'node:assert/strict'
import { layer } from './layer.ts'
import { softmax } from '../009/weights.ts'

const rows = layer([0,1,2])
const second = rows[1]
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9)
const total = (xs: number[]) => xs.reduce((a,b) => a + b, 0)

switch (process.argv[2]) {
  case 'position': {
    const [a,b] = second.x
    const key = [a,b]
    const value = [b,a]
    const products = rows.map(({ x }) => a * x[0] + b * x[1])
    assert.deepEqual(second.q, [0,1.5])
    assert.deepEqual(products, [0,2.25,1.5])
    const changed = [...second.scores]
    changed[2] = b * 9 / Math.sqrt(2)
    assert.deepEqual(softmax(changed, second.mask).weights, second.weights)
    assert.notDeepEqual(softmax(changed).weights, softmax(second.scores).weights)
    close(total(second.weights), 1)
    close(second.context[0], value[0] * second.weights[1])
    close(second.context[1], second.weights[0])
    console.log({ query: second.q, key, value, products, weights: second.weights, context: second.context })
    console.log('POSITION PASS 3 → 2')
    break
  }
  case 'word': {
    const [u,v] = second.output
    assert.deepEqual(second.logits, [u,v,u-v,-u])
    const longer = layer([0,1,2,1])
    const extended = longer[1]
    assert.deepEqual(extended.weights, [...second.weights, 0])
    assert.deepEqual(extended.probabilities, second.probabilities)
    assert.equal(extended.weights.length, extended.probabilities.length)
    assert.notDeepEqual(extended.weights, extended.probabilities)
    close(total(extended.probabilities), 1)
    const edited = layer([0,1,2,0])
    assert.deepEqual(edited[1].probabilities, extended.probabilities)
    assert.notDeepEqual(edited[3].probabilities, longer[3].probabilities)
    console.log({ logits: second.logits, positions: extended.weights, vocabulary: extended.probabilities })
    console.log('WORD PASS 4 → 4')
    break
  }
  default: throw Error('请选择 position 或 word')
}
