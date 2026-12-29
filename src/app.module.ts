import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
// import { createObserveModule } from '@nestjs/observe';
import { envValidationSchema } from './config/env.validation.js';
import { dataSourceOptions } from './database/data-source.js';

import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

import { AuthModule } from './modules/auth/auth.module.js';
import { TeamsModule } from './modules/teams/teams.module.js';
import { PlayersModule } from './modules/players/players.module.js';
import { MatchesModule } from './modules/matches/matches.module.js';
import { LeaderboardModule } from './modules/leaderboard/leaderboard.module.js';
import { AnalyticsModule } from './modules/analytics/analytics.module.js';
import { OrganizersModule } from './modules/organizers/organizers.module.js';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module.js';
import { CustomersModule } from './modules/customers/customers.module.js';
import { StorageModule } from './storage/storage.module.js';
import { NotificationsModule } from './modules/notifications/notifications.module.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { OpenMatchesModule } from './modules/open-matches/open-matches.module.js';

// export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: envValidationSchema,
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: () => ({
        ...dataSourceOptions,
        entities: [],
        migrations: [],
        autoLoadEntities: true,
        migrationsRun: false,
      }),
    }),
    AuthModule,
    CustomersModule,
    TeamsModule,
    PlayersModule,
    MatchesModule,
    LeaderboardModule,
    AnalyticsModule,
    OrganizersModule,
    SubscriptionsModule,
    NotificationsModule,
    StorageModule,
    AdminModule,
    OpenMatchesModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}