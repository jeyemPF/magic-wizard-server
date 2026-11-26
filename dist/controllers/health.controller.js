export const getHealth = (_req, res, next) => {
    try {
        res.status(200).json({
            success: true,
            message: 'API is running successfully',
            data: {
                status: 'healthy',
                timestamp: new Date().toISOString(),
            },
        });
    }
    catch (err) {
        next(err);
    }
};
//# sourceMappingURL=health.controller.js.map