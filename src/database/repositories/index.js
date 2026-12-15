import { usersRepo } from './users.js';
import { messagesRepo } from './messages.js';
import { settingsRepo, adminsRepo, commandConfigRepo } from './settings.js';
import { usageRepo, apiUsageRepo, errorsRepo } from './usage.js';
import { outboxRepo, processedRepo } from './outbox.js';
import { aiRepo } from './ai.js';
import { gamesRepo } from './games.js';
import { notesRepo, todosRepo, remindersRepo, pendingActionsRepo, userDataRepo } from './userdata.js';

export function createRepos(db) {
  return {
    db,
    users: usersRepo(db),
    messages: messagesRepo(db),
    settings: settingsRepo(db),
    admins: adminsRepo(db),
    commandConfig: commandConfigRepo(db),
    usage: usageRepo(db),
    apiUsage: apiUsageRepo(db),
    errors: errorsRepo(db),
    outbox: outboxRepo(db),
    processed: processedRepo(db),
    ai: aiRepo(db),
    games: gamesRepo(db),
    notes: notesRepo(db),
    todos: todosRepo(db),
    reminders: remindersRepo(db),
    pending: pendingActionsRepo(db),
    userData: userDataRepo(db),
  };
}
