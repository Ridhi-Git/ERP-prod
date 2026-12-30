/* Made-up records in the ERP's own shapes, for the demo page and the tests. */
export const demoRecords = (): Record<string, unknown> => ({
  pt_masterDB: {
    mdb_1: { sku: 'DEMO-CUSHION-1', brand: 'CPC', articleType: 'Cushion', subtype: 'Plain', color: 'Blue', size: '18x18', manufacturer: 'Ridhi', cuttingRequired: true,
      fabric: 'Sheeting', consumption: 0.5, isZip: true, chainLength: 16, zipQty: 1, packType: 'Polythene', packMaterial: '12x10', addedAt: '2026-01-05T00:00:00.000Z', mergedFrom: 'DEMO-OLD' },
    mdb_2: { sku: 'DEMO-TABLE-1', brand: 'CPC', articleType: 'Table cover', subtype: 'Printed', color: 'Red', size: '60x90', manufacturer: 'Ridhi', cuttingRequired: true },
  },
  pt_masters: {
    articleType: { r0: { code: 'CUSHION', desc: 'Cushion', active: true }, r1: { code: 'TABLECOVER', desc: 'Table cover', active: true } },
    articleSubtype: { r0: { code: 'PLAIN', desc: 'Plain', parentCode: 'CUSHION' }, r1: { code: 'PRINTED', desc: 'Printed', parentCode: 'TABLECOVER' } },
    colour: { r0: { code: 'BLUE', desc: 'Blue' }, r1: { code: 'RED', desc: 'Red', noPrint: true } },
    size: { r0: { code: '18X18', desc: '18x18' }, r1: { code: '60X90', desc: '60x90' } },
    packOf: { r0: { code: '2', desc: '2' } }, employmentType: { r0: { code: 'JW', desc: 'Contractor' } }, department: { r0: { code: 'ST', desc: 'Stitching' } },
    printRule: [{ articleType: 'Table cover', subtype: 'Printed', print: true, fabric: '*', issueAs: 'cut' }],
    skuCode: { skc_demo: { article: 'Cushion', subtype: 'Plain', size: '18x18', base: 'DEMO-60' } },
    fabricType: [{ desc: 'Sheeting' }, { desc: 'Cambric' }],
    recipe: { 'cushion|plain|18x18': { articleType: 'Cushion', subtype: 'Plain', size: '18x18', fabric: 'Sheeting', consumption: '0.5', cuttingRequired: 'yes' } },
    greigeRfd: { g01: { order: 1, rfd: 'Demo sheeting', greige: 'Demo grey', count: '30', constr: '60x60', gw: 63, rw: 60 } },
    vendorBook: { v01: { order: 1, name: 'Demo Cloth House', type: 'greige', phone: '9000000000', city: 'Jaipur' } },
  },
  pt_poSettings: { company: 'Demo Block Prints', address: '1 Sample Road, Jaipur', gstin: '', phone: '9000000001', email: 'demo@example.com', terms: 'Delivery in 15 days.' },
})

export const demoUsage: Record<string, Record<string, number>> = { 'DEMO-TABLE-1': { 'Order Book': 2, Cutting: 1 } }
