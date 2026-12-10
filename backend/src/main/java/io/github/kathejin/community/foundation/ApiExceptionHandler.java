package io.github.kathejin.community.foundation;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

@RestControllerAdvice
class ApiExceptionHandler extends ResponseEntityExceptionHandler {
    private static final Logger LOG = LoggerFactory.getLogger(ApiExceptionHandler.class);

    @Override
    protected ResponseEntity<Object> handleExceptionInternal(Exception ex, Object body,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        String detail = status.value() == 400 ? "Check the request parameters and body."
                : "The request could not be completed.";
        var problem = ProblemDetail.forStatusAndDetail(status, detail);
        String code = switch (status.value()) {
            case 400 -> ex instanceof org.springframework.web.server.ResponseStatusException e
                    && "REGISTRATION_FORM_EXPIRED".equals(e.getReason()) ? "REGISTRATION_FORM_EXPIRED" : "INVALID_REQUEST";
            case 401 -> "UNAUTHENTICATED";
            case 403 -> "FORBIDDEN";
            case 404 -> "NOT_FOUND";
            case 409 -> ex instanceof org.springframework.web.server.ResponseStatusException e
                    && "HANDLE_UNAVAILABLE".equals(e.getReason()) ? "HANDLE_UNAVAILABLE" : "CONFLICT";
            default -> "REQUEST_FAILED";
        };
        problem.setProperty("code", code);
        return super.handleExceptionInternal(ex, problem,
                headers, status, request);
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ProblemDetail> unexpected(Exception ex) {
        for (Throwable cause=ex; cause!=null; cause=cause.getCause()) {
            if (cause instanceof java.sql.SQLException sql) {
                if ("P3002".equals(sql.getSQLState())) {
                    var problem=ProblemDetail.forStatus(HttpStatus.FORBIDDEN);
                    problem.setProperty("code","FORBIDDEN");
                    return ResponseEntity.status(HttpStatus.FORBIDDEN).body(problem);
                }
                if ("P3001".equals(sql.getSQLState())) {
                    var problem=ProblemDetail.forStatus(HttpStatus.CONFLICT);
                    problem.setProperty("code","QUOTA_EXHAUSTED");
                    return ResponseEntity.status(HttpStatus.CONFLICT).body(problem);
                }
                if ("23514".equals(sql.getSQLState()) && sql.getMessage()!=null
                        && (sql.getMessage().contains("controlled_post_length") || sql.getMessage().contains("controlled_reply_length"))) {
                    var problem=ProblemDetail.forStatus(HttpStatus.BAD_REQUEST);
                    problem.setProperty("code","BODY_TOO_LONG");
                    return ResponseEntity.badRequest().body(problem);
                }
            }
        }
        LOG.error("Unhandled request failure ({})", ex.getClass().getName());
        var problem = ProblemDetail.forStatusAndDetail(HttpStatus.INTERNAL_SERVER_ERROR, "An internal error occurred.");
        problem.setProperty("code", "REQUEST_FAILED");
        return ResponseEntity.internalServerError().body(problem);
    }
}
