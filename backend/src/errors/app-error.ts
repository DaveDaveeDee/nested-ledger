export class AppError extends Error {
    constructor(
        public statusCode: number,
        message: string
    ) {
        super(message)
        this.name = 'AppError'
        Object.setPrototypeOf(this, new.target.prototype)
    }
}

export class NotFoundError extends AppError {
    constructor(message: string = 'Resource not found') {
        super(404, message)
        this.name = 'NotFoundError'
    }
}

export class BadRequestError extends AppError {
    constructor(message: string = 'Bad request') {
        super(400, message)
        this.name = 'BadRequestError'
    }
}

export class ConflictError extends AppError {
    constructor(message: string = 'Conflict') {
        super(409, message)
        this.name = 'ConflictError'
    }
}
