/**
 * @openapi
 * tags:
 *   - name: Health
 *     description: Health Check
 */

/**
 * @openapi
 * /api/health/live:
 *   get:
 *     summary: Get health status
 *     tags:
 *       - Health
 *     responses:
 *       200:
 *         description: Service is healthy
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: OK
 *                 message:
 *                   type: string
 *                   example: Service healthy
 *                 charactersCount:
 *                   type: integer
 *                   example: 12
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 *                   example: 2026-03-08T14:45:15.437Z
  *                 uptimeSeconds:
 *                   type: number
 *                   format: number
 *                   example: 1.25
 *       500:
 *         description: Health check failed
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: ERROR
 *                 message:
 *                   type: string
 *                   example: Health check failed
 *                 error:
 *                   type: string
 *                   example: ENOENT no such file or directory, open 'src/db/data.json'
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 *                   example: 2026-03-08T14:45:15.437Z*
 *                 uptimeSeconds:
 *                   type: number
 *                   format: number
 *                   example: 1.25
 */

/**
 * @openapi
 * /api/health/ready:
 *   get:
 *     summary: Get readiness status
 *     tags:
 *       - Health
 *     responses:
 *       200:
 *         description: Service is ready
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: OK
 *                 message:
 *                   type: string
 *                   example: Service ready
 *                 checks:
 *                   type: object
 *                   properties:
 *                     dataFile:
 *                       type: string
 *                       example: OK
 *                     rabbitmq:
 *                       type: string
 *                       example: OK
 *                     database:
 *                       type: string
 *                       example: OK
 *                 charactersCount:
 *                   type: integer
 *                   example: 12
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 *                   example: 2026-03-08T14:45:15.437Z
 *                 uptimeSeconds:
 *                   type: number
 *                   format: number
 *                   example: 1.25
 *       503:
 *         description: Service not ready
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status:
 *                   type: string
 *                   example: ERROR
 *                 message:
 *                   type: string
 *                   example: Service not ready
 *                 checks:
 *                   type: object
 *                   properties:
 *                     dataFile:
 *                       type: string
 *                       example: OK
 *                     rabbitmq:
 *                       type: string
 *                       example: ERROR
 *                     database:
 *                       type: string
 *                       example: OK
 *                 error:
 *                   type: string
 *                   example: connect ECONNREFUSED rabbitmq:5672
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 *                   example: 2026-03-08T14:45:15.437Z
 *                 uptimeSeconds:
 *                   type: number
 *                   format: number
 *                   example: 1.25
 */
