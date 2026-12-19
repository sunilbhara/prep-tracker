import { companyDomain } from './companyDomains'

describe('company domains', () => {
  it('finds a company by name, ignoring a bracketed note and case', () => {
    expect(companyDomain('Adobe')).toBe('adobe.com')
    expect(companyDomain('Oracle (OCI)')).toBe('oracle.com')
    expect(companyDomain('dream11 (Dream Sports)')).toBe('dreamsports.group')
    expect(companyDomain('Unknown Startup')).toBeNull()
  })
})
