# Magic Spell Arena integration

## Running the game

The client and server build independently. Install dependencies with `npm ci` in each directory. From the server directory, configure `.env` using `.env.example` and run `npm run dev`. From the client directory run `npm run dev`. Open the Vite URL. Practice works without starting MongoDB or the backend.

For two devices on the same network, use the server machine's actual LAN address. Example for 192.168.1.20:

- Server environment: `HOST=0.0.0.0`, `PORT=3000`, `CORS_ORIGINS=http://192.168.1.20:5173`, and a valid `MONGODB_URI`.
- Client environment: `VITE_GAME_ENDPOINT=http://192.168.1.20:3000`. Restart Vite after changing it.
- Start Vite with `npm run dev -- --host 0.0.0.0`. Open `http://192.168.1.20:5173` on both devices. Invitations use the address in the host's browser. Allow the two ports on your private network as needed.
- In production build the server using `npm run build`, then `npm start`. Serve the client's Vite build over HTTPS. Set the frontend origin and public HTTPS/WSS backend URL before building. The reverse proxy must forward both HTTP requests and WebSocket upgrades. Atlas only needs to allow the backend's network.

## Frontend and referee

React/Vite renders the Home, GameDialogs, WizardSelection, Lobby and Hud screens through GameScreen. useGameSession tracks the active room, dialogs, members and match view; usePracticeMatch runs the existing game/Match locally and fills unoccupied wizard choices with bots. Practice and online play still use the same ten-character roster and engine. Nicknames are normalized and validated by the shared nickname module (1–20 characters). Wizard, language and sound preferences are browser-local. The nickname, reconnect token and optional account login are tab-scoped. Room membership and permissions are server-owned.

Before integration the client already used Colyseus WebSockets, a character-availability HTTP endpoint, invite URLs and a standalone in-memory referee. There was no registered-player service or lobby simulation to replace. The referee now lives in the backend. The backend builds the match simulation from src/websocket, game types and rules from src/models, and shared gameplay helpers from src/utils. Keep the game modules in sync across the backend and frontend repositories when changing game rules or protocol types. New UI controls extend the existing landing and lobby screens.

## HTTP API

Prefix: `/api/v1`. Send JSON bodies with Content-Type application/json. Treat room IDs and invite URLs as private shareable capabilities. New IDs use eight uppercase letters and digits displayed as two groups, for example `K7M2-QX9A`. Manual entry also accepts lowercase and compact codes. MongoDB reserves each ID before the room opens. There is no public lobby directory.

| Method and path                     | Input and result                                                                                                                                                        |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST /accounts/register             | Username and password. Returns 201 with a one-day account token and username.                                                                                           |
| POST /accounts/login                | Same credentials. Returns 200 with a new account token.                                                                                                                 |
| DELETE /accounts/session            | Account bearer token. Revokes that login and returns 204.                                                                                                               |
| POST /lobbies                       | Name and integer character (0–9). Optional account bearer. Returns 201 with a Colyseus seat reservation.                                                                |
| GET /lobbies/:id                    | Public-to-code-holder roster, host, phase, roomId and expiration. An optional invitation bearer must match. A recently closed room returns 410; unknown IDs return 404. |
| POST /lobbies/:id/join              | Name, character, optional invite value and optional account bearer. Returns a seat reservation. The server rechecks wizard availability when the socket consumes it.    |
| PATCH /lobbies/:id/me               | Player bearer. Set name, character or both. Returns 204.                                                                                                                |
| DELETE /lobbies/:id/players/me      | Player bearer. Leave the waiting room. Returns 204.                                                                                                                     |
| DELETE /lobbies/:id/players/:player | Host's player bearer. Removes a member. Returns 204.                                                                                                                    |
| POST /lobbies/:id/start             | Host's player bearer. All humans must be present and ready. Returns 204.                                                                                                |

Consume reservations with the Colyseus SDK. The server generates the host credential; guest access requires no login. The player's private REST credential arrives in the socket's player_session message on sync. Public player IDs do not authorize mutations. A registered account can hold one seat per room. A guest is identified by its private session, so a reload of the same tab reconnects during the grace period. Start and ready commands are also available over the authenticated socket.

## Socket events and persistence

- `player_joined`, `player_left`, `player_updated`, `player_removed`: affected player ID.
- `host_changed`: new host ID.
- `lobby_updated`: authoritative snapshot with members, host, room ID, invite, phase, disconnected player IDs, registered player IDs and expiry. The compatibility `lobby` event carries the same snapshot.
- `match_started`: room ID and final roster, including bots. `view` carries each player's private frame and `record` publishes the replay at reveal.
- Clients send `sync` after joining/reconnecting to recover their private session credential and latest snapshot. `intent` supplies input for the existing engine. The server binds input to the sending socket.
- One Node process owns each live room. A dropped player gets ten seconds to reconnect. The host role passes on departure. A lobby expires after two hours or closes when its last participant leaves. MongoDB checkpoints the roster, phase and expiry, stores registered accounts and hashed account-session tokens, and expires temporary records with TTL indexes. A process restart ends live games; a checkpoint does not replay a running simulation. Deploy one backend replica with this configuration.

## Verification

From server run `npm run check`. From client run `npm test` and `npm run build`. For the live multiplayer suite, first build the server, configure Atlas access, install Playwright Chromium or set `CHROME_PATH`, then run `node tests/local-browser.mjs` from client. It launches backend port 2593 and Vite port 5193, creates temporary lobbies, and uses isolated browser sessions. It exercises roster changes, admission, host authorization, simulator privacy and reconnection.

## Find Match

Signed-in players enter the standard queue from the landing page. The backend authenticates the HTTP seat request, then sends search counts, confirmation deadlines and acceptance updates over the search WebSocket. A full group receives an offer immediately. After the oldest search reaches the fallback delay, the server takes all available real players up to the cap and fills the remaining seats with AI. A decline or disconnect requeues the other players. At confirmation expiry only players who accepted stay queued.

| Backend environment variable | Default | Allowed values |
| --- | --- | --- |
| `MATCHMAKING_SIZE` | 10 | 2–10 players |
| `MATCHMAKING_BOT_WAIT_SECONDS` | 45 | 1–600 seconds |
| `MATCHMAKING_ACCEPT_SECONDS` | 20 | 2–120 seconds |

Every human must accept. Each receives an individual reservation for the same arena and locks in a wizard. Conflicting picks are resolved by the server. Play starts when every human is connected and has confirmed a distinct wizard. An incomplete draft closes after 90 seconds. Matched players see the results and leave individually for the main menu. Only private rooms support invitations and returning the group to the lobby.

Run one backend process. Queue entries, account occupancy, and active simulations are in memory. Account sessions and lobby checkpoints use MongoDB. A service restart ends active searches. Multiple replicas would need shared presence, matchmaking coordination, and room routing.
