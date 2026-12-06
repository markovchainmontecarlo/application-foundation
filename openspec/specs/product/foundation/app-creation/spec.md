# product/foundation/app-creation Specification

## Purpose

Lets a person or a host create an application in the monorepo without waiting for generation, a build or setup, then start, stop and save it.

## Requirements

### Requirement: A prepared application is kept ready

The lifecycle tool SHALL keep at least one prepared application: generated in the monorepo with its own NestJS API, its database created, its API built and its servers running. Preparation SHALL run one at a time and SHALL remove what a failed preparation left behind before preparing again.

#### Scenario: Preparing a spare

- **WHEN** `npm run app:prepare` runs and no prepared application exists
- **THEN** it generates an application under a new identifier with free ports, creates its role and database, builds its API, gives it its own Git repository, starts its servers and only then marks it prepared

### Requirement: Creation claims a prepared application

Creating an application SHALL claim a prepared application, SHALL NOT generate, install, build or provision when one is ready and running, SHALL return the running application's identifier and addresses, and SHALL start preparing a replacement in the background.

#### Scenario: Prepared application ready

- **WHEN** a person runs `npm run app:create -- "Journal"` while a prepared application is running
- **THEN** that application is claimed and titled "Journal", its addresses are returned, the response reports that nothing was prepared or started, and a replacement is prepared in the background

### Requirement: Creation without a prepared application does the work and says so

When no prepared application is ready, or a claimed application's servers are not running, creation SHALL do the missing preparation or start then and SHALL report that it did.

#### Scenario: No prepared application

- **WHEN** a person creates an application while none is prepared
- **THEN** creation prepares one first, says so, and returns a running application

### Requirement: Starting serves without a build first

Starting an application SHALL create its role and database when they are missing, SHALL run its built API directly beside a watch build and its web server without building first when a build exists, and SHALL deliver source edits to the running application without a manual rebuild or restart.

#### Scenario: Starting a prepared application

- **WHEN** a person runs `npm run app:start -- <id>` for an application whose API is built
- **THEN** its database exists, its web and API servers answer, and a later source edit reaches the running application

### Requirement: A running application can be stopped

The lifecycle tool SHALL stop an application it started.

#### Scenario: Stopping

- **WHEN** a person runs `npm run app:stop -- <id>` for a running application
- **THEN** its API, watch build and web server stop

### Requirement: Each created application has its own Git history

Each application SHALL have, from preparation, its own Git repository that tracks only its directories over the same working files the monorepo runs. One save operation SHALL commit the application's current state, record the foundation revision it was made against and push when a remote named `origin` is configured. Nothing SHALL save automatically. The foundation's own Git SHALL NOT see created applications.

#### Scenario: Saving with a remote

- **WHEN** a person runs `npm run app:save -- <id> "message"` for an application whose repository has an `origin` remote
- **THEN** its directories are committed to its own repository with the foundation revision recorded and the commit is pushed, and the foundation's Git status is unchanged

### Requirement: Lifecycle state is files and running servers

The lifecycle SHALL keep no registry, gateway or supervising service: its state SHALL be files under `.apps/` and whether an application's servers answer.

#### Scenario: After a machine restart

- **WHEN** the machine restarts and a person creates or starts an application
- **THEN** the tool derives what is prepared and running from `.apps/` and the servers' answers and starts what is needed
