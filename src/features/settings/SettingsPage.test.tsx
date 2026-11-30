import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mockUseAuth = vi.fn()

vi.mock('@/auth/auth', () => ({
  useAuth: () => mockUseAuth(),
}))

vi.mock('@/lib/appState', () => ({
  useAppState: () => ({
    screen: 'board',
    businessUnit: 'All',
    searchQuery: '',
    filterLicensorIds: new Set<string>(),
    pipelineView: 'all',
    groupBy: 'none',
    colorBy: 'none',
  }),
}))

vi.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
    },
  },
}))

vi.mock('./api', () => ({
  fetchSavedViews: vi.fn().mockResolvedValue([]),
  saveCurrentView: vi.fn(),
}))

vi.mock('@/features/operating/api', () => ({
  fetchWorkflowTemplates: vi.fn().mockResolvedValue([]),
  createWorkflowTemplate: vi.fn(),
}))

import { SettingsPage } from './SettingsPage'

describe('PopPIM SettingsPage embedded admin tabs', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders AI Settings iframe inline and Users & Roles tab for administrators', () => {
    mockUseAuth.mockReturnValue({
      user: {
        id: 'u-admin',
        email: 'admin@designflow.app',
        role: { id: 'administrator', name: 'administrator' },
      },
    })

    const html = renderToStaticMarkup(<SettingsPage />)
    expect(html).toContain('AI Settings')
    expect(html).toContain('Users &amp; Roles')
    expect(html).toContain('https://admin.designflow.app/ai-settings?app=poppim&amp;embed=1')
    expect(html).toContain('title="PopPIM AI Settings"')
  })

  it('hides admin embed tabs from non-administrators', () => {
    mockUseAuth.mockReturnValue({
      user: {
        id: 'u-staff',
        email: 'staff@designflow.app',
        role: { id: 'designer', name: 'designer' },
      },
    })

    const html = renderToStaticMarkup(<SettingsPage />)
    expect(html).not.toContain('PopPIM AI Settings')
    expect(html).not.toContain('Users &amp; Roles')
    expect(html).toContain('Saved views')
  })
})
