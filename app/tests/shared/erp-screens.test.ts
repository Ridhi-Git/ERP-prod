import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addressOf, findInAddress, missingPage, ownAddressOf, screenInAddress } from '../../frontend/frame/erpScreens.ts'

test('a person with only Master Database keeps what that page held: SKUs, BOMs, fabric and vendors', () => {
  assert.equal(missingPage(['pmdb'], 'sku'), undefined)
  assert.equal(missingPage(['pmdb'], 'recipe'), undefined)
  assert.equal(missingPage(['pmdb'], 'vendors'), undefined)
  assert.equal(missingPage(['pmdb'], 'greige-rfd'), undefined)
  assert.equal(missingPage(['pmdb'], 'colour'), 'mst')
  assert.equal(missingPage(['pmdb'], 'company'), 'mst')
})

test('a person with only Masters opens the lists, not SKUs or BOMs', () => {
  assert.equal(missingPage(['mst'], 'colour'), undefined)
  assert.equal(missingPage(['mst'], 'company'), undefined)
  assert.equal(missingPage(['mst'], 'vendors'), 'pmdb')
  assert.equal(missingPage(['mst'], 'sku'), 'pmdb')
  assert.equal(missingPage(['mst'], 'recipe'), 'pmdb')
})

test('the front page needs neither in particular, and an ERP that names no pages keeps none back', () => {
  assert.equal(missingPage(['mst'], ''), undefined)
  assert.equal(missingPage(undefined, 'sku'), undefined)
})

test('the screen is read from the pages own address and nothing else of the site', () => {
  assert.equal(screenInAddress('#masters/company'), 'company')
  assert.equal(screenInAddress('#masters'), '')
  assert.equal(screenInAddress('#home'), '')
  assert.equal(screenInAddress(''), '')
  assert.equal(addressOf('sku'), '#masters/sku')
  assert.equal(addressOf(''), '#masters')
})

test('moving between screens keeps the pages own file, whoever asks', () => {
  assert.equal(ownAddressOf('https://erp.example.test/erp2/erp2.html#masters/sku', 'company'), 'https://erp.example.test/erp2/erp2.html#masters/company')
  assert.equal(ownAddressOf('https://erp.example.test/erp2/erp2.html', ''), 'https://erp.example.test/erp2/erp2.html#masters')
})

test('a link from elsewhere in the ERP carries what to search for, slashes and all', () => {
  const address = ownAddressOf('https://erp.example.test/erp2/erp2.html', 'sku', 'DEMO/1 blue')
  assert.equal(screenInAddress(new URL(address).hash), 'sku')
  assert.equal(findInAddress(new URL(address).hash), 'DEMO/1 blue')
  assert.equal(findInAddress('#masters/sku'), '')
})
