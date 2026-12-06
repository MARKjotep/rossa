export class DatabaseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DatabaseError";
  }
}

/** The SQLite write reservation was not acquired within the admission budget. */
export class SqliteAdmissionTimeoutError extends DatabaseError {
  constructor() {
    super("The database write admission timed out.");
    this.name = "SqliteAdmissionTimeoutError";
  }
}

export class UniqueConstraintError extends DatabaseError {
  constructor(message: string) {
    super(message);
    this.name = "UniqueConstraintError";
  }
}

export class ForeignKeyError extends DatabaseError {
  constructor(message = "Cannot modify a record referenced by another table.") {
    super(message);
    this.name = "ForeignKeyError";
  }
}
