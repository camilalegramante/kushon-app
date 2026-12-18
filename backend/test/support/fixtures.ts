import type { Prisma, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import type { PrismaService } from '../../src/infra/database/prisma.service';

/**
 * Creates rows with valid defaults. Pass only the fields the test cares about.
 * Names and emails are unique per call.
 */
export class Fixtures {
  static readonly PASSWORD = 'secret123';

  private sequence = 0;

  constructor(private readonly prisma: PrismaService) {}

  async user(overrides: Partial<Prisma.UserCreateInput> = {}) {
    return this.createUser('USER', overrides);
  }

  async admin(overrides: Partial<Prisma.UserCreateInput> = {}) {
    return this.createUser('ADMIN', overrides);
  }

  async publisher(overrides: Partial<Prisma.PublisherCreateInput> = {}) {
    return this.prisma.publisher.create({
      data: { name: `Publisher ${++this.sequence}`, ...overrides },
    });
  }

  /** A title with volumes numbered 1..volumes, and its own publisher unless given one. */
  async title({
    volumes = 0,
    publisherId,
    ...overrides
  }: Partial<Omit<Prisma.TitleUncheckedCreateInput, 'volumes'>> & {
    volumes?: number;
  } = {}) {
    const n = ++this.sequence;
    return this.prisma.title.create({
      data: {
        name: `Title ${n}`,
        slug: `title-${n}`,
        publisherId: publisherId ?? (await this.publisher()).id,
        ...overrides,
        volumes: {
          create: Array.from({ length: volumes }, (_, i) => ({
            number: i + 1,
            title: `Volume ${i + 1}`,
          })),
        },
      },
      include: { volumes: { orderBy: { number: 'asc' } } },
    });
  }

  async ownedVolume(userId: string, volumeId: string) {
    return this.prisma.userVolume.create({
      data: { userId, volumeId, owned: true },
    });
  }

  async emailPreference(userId: string, titleId: string, enabled = true) {
    return this.prisma.notificationPreference.create({
      data: { userId, titleId, emailOnNewVolume: enabled },
    });
  }

  private async createUser(
    role: Role,
    overrides: Partial<Prisma.UserCreateInput>,
  ) {
    const n = ++this.sequence;
    return this.prisma.user.create({
      data: {
        name: `User ${n}`,
        email: `user${n}@example.com`,
        // Cost 4 is bcrypt's minimum, to keep tests fast.
        password: await bcrypt.hash(Fixtures.PASSWORD, 4),
        userRoles: { create: { role } },
        ...overrides,
      },
    });
  }
}
