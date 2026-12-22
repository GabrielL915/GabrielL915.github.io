export interface Project {
  name: string
  repo: string
  summary: string
  tech: string[]
  year: number
}

export const projects: Project[] = [
  {
    name: 'Rinha de Backend 2025',
    repo: 'rinha-backend-2025-hono',
    summary: 'Backend em Hono e Bun, com filas em BullMQ e Redis atrás de um Nginx.',
    tech: ['Bun', 'Hono', 'Redis', 'BullMQ'],
    year: 2026,
  },
  {
    name: 'Task Timer',
    repo: 'my-task-timer',
    summary: 'Aplicação fullstack em um monorepo Nx, com Angular na interface e NestJS na API.',
    tech: ['Angular', 'NestJS', 'PostgreSQL'],
    year: 2025,
  },
  {
    name: 'Meal Planner',
    repo: 'meal-planner',
    summary: 'Organiza as idas ao mercado para evitar desperdício.',
    tech: ['Next.js', 'Drizzle', 'PostgreSQL'],
    year: 2024,
  },
  {
    name: 'Fin',
    repo: 'Fin',
    summary: 'Aplicação de terminal com interface em texto.',
    tech: ['Go', 'TUI'],
    year: 2025,
  },
  {
    name: 'Backup System',
    repo: 'backup-system',
    summary: 'Backup simples e rápido.',
    tech: ['Java'],
    year: 2024,
  },
  {
    name: 'Parking Control',
    repo: 'ParkingControl',
    summary: 'API REST para gerir as vagas de estacionamento de um prédio.',
    tech: ['Java', 'Spring', 'H2'],
    year: 2024,
  },
  {
    name: 'Web Search CLI',
    repo: 'web-search-cli',
    summary: 'Buscas na web direto do terminal, pensado para Windows.',
    tech: ['Go'],
    year: 2024,
  },
  {
    name: 'Escola TI Backend',
    repo: 'escola-ti-backend',
    summary: 'Projeto da Escola de TI 2023.',
    tech: ['NestJS', 'Knex', 'PostgreSQL'],
    year: 2024,
  },
  {
    name: 'Auth API',
    repo: 'auth-api',
    summary: 'Autenticação com JWT, seguindo Clean Architecture.',
    tech: ['NestJS', 'Knex', 'Docker'],
    year: 2023,
  },
  {
    name: 'Tabela Hash',
    repo: 'Tabela-hash',
    summary: 'Implementação de uma tabela hash.',
    tech: ['C++'],
    year: 2023,
  },
]

export const PICKED_COUNT = 3

export function projectUrl(project: Project) {
  return `https://github.com/GabrielL915/${project.repo}`
}
